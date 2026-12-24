import type { Language } from '../types';
import { LITURGICAL_DAY_KEY } from '../data-safety/keyRegistry';
import { readJson, writeJson } from '../data-safety/safeStorage';
import { localISODate } from './dates';
import { fetchJson } from './fetchJson';


// Interface matching our API response
export interface LiturgicalCelebration {
    title: string;
    colour: string;
    rank: string;
    rank_num: number;
}

export interface LiturgicalDay {
    date: string;
    season: string;
    season_week: number;
    celebrations: LiturgicalCelebration[];
    weekday: string;
}

// Map Romcal colors to our specific hex values
export const getLiturgicalColorHex = (colorName: string): string => {
    const lower = colorName ? colorName.toLowerCase() : 'green';
    if (lower.includes('green') || lower.includes('verde')) return '#10B981'; // emerald-500
    if (lower.includes('violet') || lower.includes('purple') || lower.includes('morado') || lower.includes('violeta')) return '#8B5CF6'; // violet-500
    if (lower.includes('white') || lower.includes('blanco')) return '#F3F4F6'; // gray-100
    if (lower.includes('red') || lower.includes('rojo')) return '#EF4444'; // red-500
    if (lower.includes('rose') || lower.includes('pink') || lower.includes('rosa')) return '#EC4899'; // pink-500
    if (lower.includes('black') || lower.includes('negro')) return '#6B7280'; // gray-500
    if (lower.includes('gold') || lower.includes('oro') || lower.includes('dorado')) return '#F59E0B'; // amber-500
    return '#10B981'; // default
};

export const getSeasonName = (season: string, language: string = 'en'): string => {
    if (!season) return language === 'es' ? 'Tiempo Ordinario' : 'Ordinary Time';

    // Normalize: replace underscores with spaces and convert to lowercase
    const normalized = season.replace(/_/g, ' ').toLowerCase();

    // Handle specific Spanish translations
    if (language === 'es') {
        if (normalized.includes('ordinary')) return 'Tiempo Ordinario';
        if (normalized.includes('advent')) return 'Adviento';
        if (normalized.includes('christmas')) return 'Navidad';
        if (normalized.includes('lent')) return 'Cuaresma';
        if (normalized.includes('easter')) return 'Pascua';
    }

    // Default English formatting: capitalize first letter of each word
    return normalized
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
};

const API_BASE = import.meta.env.DEV ? 'https://praying-the-rosary.vercel.app' : '';
const API_URL = `${API_BASE}/api/liturgy`;

// Calculate Easter Sunday using Meeus/Jones/Butcher algorithm
function calculateEaster(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
}

/** The first Sunday on or after a day. Months count from 0. */
function sundayFrom(year: number, month: number, day: number): Date {
    const date = new Date(year, month, day);
    date.setDate(date.getDate() + ((7 - date.getDay()) % 7));
    return date;
}

/** The season and its colour, by the rules of the General Roman Calendar. */
function seasonOf(date: Date): { season: string; colour: string } {
    const year = date.getFullYear();
    const today = new Date(year, date.getMonth(), date.getDate());
    const easter = calculateEaster(year);
    const fromEaster = (days: number) => new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + days);

    // Christmas lasts until the first Sunday after January 6, the Baptism of the Lord.
    if (today <= sundayFrom(year, 0, 7) || today >= new Date(year, 11, 25)) return { season: 'christmas_time', colour: 'white' };
    // Advent begins on the fourth Sunday before Christmas.
    if (today >= sundayFrom(year, 10, 27)) return { season: 'advent', colour: 'violet' };
    if (today >= fromEaster(-46) && today < easter) return { season: 'lent', colour: 'violet' };
    if (today >= easter && today <= fromEaster(49)) return { season: 'easter_time', colour: 'white' };
    return { season: 'ordinary_time', colour: 'green' };
}

/**
 * The day without the server. It gives the date, the season and its colour. The
 * name of the day stays empty, because the feasts are not known here (Task T4.5.1).
 */
export function getFallbackLiturgicalData(date: Date, language: string): LiturgicalDay {
    const { season, colour } = seasonOf(date);
    return {
        date: localISODate(date),
        season,
        season_week: 0,
        weekday: date.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { weekday: 'long' }),
        celebrations: [{ title: '', colour, rank: 'WEEKDAY', rank_num: 13 }],
    };
}

const isLiturgicalDay = (value: unknown): value is LiturgicalDay => {
    const day = value as Partial<LiturgicalDay> | null;
    return typeof day?.date === 'string' && typeof day.season === 'string' && Array.isArray(day.celebrations) && typeof day.celebrations[0]?.colour === 'string';
};

interface SavedDay {
    /** The day and language that were asked for. */
    asked: string;
    day: LiturgicalDay;
}

const TIME_LIMIT_MS = 6000;
/** What was asked for since the app was opened, finished or still on its way. */
const requests = new Map<string, Promise<LiturgicalDay>>();

/**
 * Asks the server for a local date (YYYY-MM-DD). Everyone who asks for the same
 * day shares one request. It fails after six seconds; the next one tries again.
 */
export function requestLiturgicalDay(date: string, language: Language): Promise<LiturgicalDay> {
    const asked = `${date}|${language}`;
    const known = requests.get(asked);
    if (known) return known;

    const request = fetchJson<unknown>(`${API_URL}?${new URLSearchParams({ date, locale: language })}`, TIME_LIMIT_MS).then((day) => {
        if (!isLiturgicalDay(day)) throw new Error('The answer is not a liturgical day');
        if (date === localISODate()) writeJson(LITURGICAL_DAY_KEY, { asked, day } satisfies SavedDay);
        return day;
    });
    requests.set(asked, request);
    request.catch(() => requests.delete(asked));
    return request;
}

/** What is known without waiting: the saved answer for this very day and language, or else the season. */
export function offlineLiturgicalDay(date: string, language: Language): LiturgicalDay {
    const saved = readJson<SavedDay | null>(LITURGICAL_DAY_KEY, null);
    if (saved?.asked === `${date}|${language}` && isLiturgicalDay(saved.day)) return saved.day;
    const [year, month, day] = date.split('-').map(Number);
    return getFallbackLiturgicalData(new Date(year, month - 1, day), language);
}

/** The day from the server, or what is known without it. Never fails. */
export const fetchLiturgicalDay = (date: Date = new Date(), language: Language = 'en'): Promise<LiturgicalDay> => {
    const asked = localISODate(date);
    return requestLiturgicalDay(asked, language).catch((error) => {
        console.error('Liturgical Calendar Fetch Error:', error);
        return offlineLiturgicalDay(asked, language);
    });
};
