/**
 * The calendar of the Church. The names come with the app (public/liturgy/v1, made by scripts/liturgy), so they are
 * there without internet. For a year without a file there are the season, the week and the colour, and no name.
 */
import type { Language } from '../types';
import { churchDayOf } from '../utils/churchYear';
import type { Season, Vestment } from '../utils/churchYear';

/** A year needs its two files, and a line in scripts/liturgy/README.md says how to make them. */
export const FIRST_YEAR = 2026;
export const LAST_YEAR = 2028;

/** `holy-week`, `triduum` and `day` are great days without one of the ranks of the Church, as Ash Wednesday. */
export type DayRank = 'solemnity' | 'feast' | 'sunday' | 'holy-week' | 'triduum' | 'day' | 'memorial' | 'optional' | 'weekday';

export interface Celebration {
    /** Empty when the day is not in a file. */
    title: string;
    /** Who the saint is, or the other name of the day: "Bishop and Martyr". */
    about?: string;
    colour: Vestment;
    rank: DayRank;
}

export interface ChurchDay extends Celebration {
    season: Season;
    /** Missing where the Church does not count the weeks. */
    week?: number;
    /** What else the Church remembers on that day. */
    also?: Celebration[];
}

/** By month and day: "01-31". */
type YearFile = Record<string, ChurchDay>;

const loaded = new Map<string, YearFile>();
const loading = new Map<string, Promise<void>>();
const yearOf = (date: string) => Number(date.slice(0, 4));

async function load(year: number, language: Language): Promise<void> {
    const response = await fetch(`/liturgy/v1/${year}.${language}.json`);
    if (!response.ok) throw new Error(`Calendar ${year}.${language}: ${response.status}`);
    loaded.set(`${year}.${language}`, (await response.json()) as YearFile);
}

/** Loads a year once. Without it the app goes on, and the next question tries again. */
export function openCalendar(year: number, language: Language): Promise<void> {
    const id = `${year}.${language}`;
    if (loaded.has(id) || year < FIRST_YEAR || year > LAST_YEAR) return Promise.resolve();
    const request = loading.get(id) ?? load(year, language)
        .catch((error: unknown) => console.warn('[Calendar]', error))
        .finally(() => loading.delete(id));
    loading.set(id, request);
    return request;
}

/** What is known at once. The name is empty until the year was loaded. */
export function knownChurchDay(date: string, language: Language): ChurchDay {
    const day = loaded.get(`${yearOf(date)}.${language}`)?.[date.slice(5)];
    if (day) return day;
    const { season, week, colour } = churchDayOf(date);
    return { season, ...(week > 0 && { week }), colour, rank: 'weekday', title: '' };
}

/** Never fails. */
export async function churchDay(date: string, language: Language): Promise<ChurchDay> {
    await openCalendar(yearOf(date), language);
    return knownChurchDay(date, language);
}
