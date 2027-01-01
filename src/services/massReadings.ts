/**
 * The readings of the Mass of a day. The official text comes from the server. Without it, the app shows the same passages
 * out of its own Bible: which ones they are is in public/readings/v1. How that list is made: scripts/readings/README.md
 */
import { readJson } from '../data-safety/safeStorage';
import type { Language } from '../types';
import { bookNamed } from '../utils/bibleBooks';
import { plainText } from '../utils/biblePassage';
import { hasWords } from '../utils/bibleReadings';
import { parseMassCitation } from '../utils/bibleRefs';
import { addDays, localISODate } from '../utils/dates';
import { apiGet } from './apiClient';
import { getPassageOf, keepBooks } from './bibleText';
import { savesData, usesMobileData, withLimit } from './keptFiles';

export interface Reading {
    title: string;
    citation?: string;
    text: string;
}

export interface DayOfReadings {
    title?: string;
    readings: Reading[];
    /** Missing when a server from before Phase 4.3 answers. */
    v2?: {
        source: { name: string; url: string; copyright: string };
        /** False when the source has no psalm. */
        complete?: boolean;
        /** In the order of `readings`. An alternative can be read in place of the reading. */
        readings: { alternatives: { citation: string; text: string }[] }[];
    };
    /** What is not the official text, but out of the Bible of the app. */
    fromOurBible?: 'all' | 'psalm';
}

type Kind = 'first' | 'psalm' | 'second' | 'other' | 'gospel';
/** One year, "12-31" to its citations, in the order in which they are read. */
type YearOfCitations = Record<string, [Kind, string][] | undefined>;

/** As long as quick play waits. */
const TIME_LIMIT_MS = 20_000;
const LIST_LIMIT_MS = 5_000;
const DAYS_AHEAD = 7;

const TITLES = {
    en: { psalm: 'Responsorial Psalm', gospel: 'Gospel', inOrder: ['Reading I', 'Reading II', 'Third Reading', 'Fourth Reading', 'Fifth Reading', 'Sixth Reading', 'Seventh Reading', 'Epistle'] },
    es: { psalm: 'Salmo Responsorial', gospel: 'Evangelio', inOrder: ['Primera Lectura', 'Segunda Lectura', 'Tercera Lectura', 'Cuarta Lectura', 'Quinta Lectura', 'Sexta Lectura', 'Séptima Lectura', 'Epístola'] },
};
const OUR_BIBLE = {
    en: { name: 'World English Bible', url: 'https://ebible.org/details.php?id=eng-web-c', copyright: '' },
    es: { name: 'Santa Biblia libre', url: 'https://ebible.org/details.php?id=spabll', copyright: '' },
};

const years = new Map<string, Promise<YearOfCitations>>();
function openYear(year: string): Promise<YearOfCitations> {
    const known = years.get(year);
    if (known) return known;
    const list = withLimit(LIST_LIMIT_MS, async (signal) => (await (await fetch(`/readings/v1/${year}.json`, { signal })).json()) as YearOfCitations);
    years.set(year, list);
    list.catch(() => years.delete(year));
    return list;
}
const citationsOf = async (date: string) => (await openYear(date.slice(0, 4)))[date.slice(5)] ?? [];

/** As it is written in each language: "Psalm 96:7-8a, 10" is "Salmo 96, 7-8a. 10". */
function written(citation: string, language: Language): string {
    if (language === 'en') return citation;
    const [, name, numbers] = /^((?:\d )?\D+?) (.*)$/.exec(citation) ?? [];
    const book = name && bookNamed(name);
    if (!book) return citation;
    return `${book.id === 'PSA' ? 'Salmo' : book.es} ${numbers.replace(/, /g, '. ').replace(/:/g, ', ').replace(/ and /g, ' y ')}`;
}

/** The text of a passage that is not on the device is empty. */
async function readingOf(title: string, citation: string, language: Language): Promise<Reading> {
    const chapters = await getPassageOf(parseMassCitation(citation), citation, language).catch((error) => {
        console.warn('[Readings]', error);
        return [];
    });
    return { title, citation: written(citation, language), text: chapters.map(({ paragraphs }) => plainText(paragraphs)).join('\n\n') };
}

/** The day out of the Bible of the app, or null when nothing of it is there. `date` is YYYY-MM-DD. */
export async function loadFromOurBible(date: string, language: Language): Promise<DayOfReadings | null> {
    const t = TITLES[language];
    let count = 0;
    const readings = await Promise.all((await citationsOf(date).catch(() => []))
        .map(([kind, citation]) => readingOf(kind === 'psalm' || kind === 'gospel' ? t[kind] : t.inOrder[count++], citation, language)));
    if (!readings.some(({ text }) => hasWords(text))) return null;
    return { readings, v2: { source: OUR_BIBLE[language], readings: readings.map(() => ({ alternatives: [] })) }, fromOurBible: 'all' };
}

/** One of the sources has no psalms. Then it comes after the first reading. */
async function withPsalm(day: DayOfReadings, date: string, language: Language): Promise<DayOfReadings> {
    if (day.v2?.complete !== false) return day;
    const [, citation] = (await citationsOf(date).catch(() => [])).find(([kind]) => kind === 'psalm') ?? [];
    const psalm = citation && await readingOf(TITLES[language].psalm, citation, language);
    if (!psalm || !hasWords(psalm.text)) return day;
    return {
        ...day,
        readings: [day.readings[0], psalm, ...day.readings.slice(1)],
        v2: { ...day.v2, readings: [day.v2.readings[0], { alternatives: [] }, ...day.v2.readings.slice(1)] },
        fromOurBible: 'psalm',
    };
}

/** The official text from the server. Fails when it has none. `date` is YYYY-MM-DD. */
export async function askForReadings(date: string, language: Language, signal?: AbortSignal): Promise<DayOfReadings> {
    const [year, month, day] = date.split('-');
    const official = await apiGet<Partial<DayOfReadings>>('readings', { date: `${month}${day}${year.slice(-2)}`, lang: language }, { limitMs: TIME_LIMIT_MS, signal });
    const { readings } = official ?? {};
    if (!readings?.some(({ text }) => hasWords(text))) throw new Error('There are no readings for this day');
    return withPsalm({ ...official, readings }, date, language);
}

/** Never fails: null when there are no readings at all. */
export const loadReadings = (date: string, language: Language): Promise<DayOfReadings | null> =>
    askForReadings(date, language).catch((error) => {
        console.warn('[Readings]', error);
        return loadFromOurBible(date, language);
    });

/** Which passages are read on a day, without the psalm. Empty when that is not known. */
export const passagesOf = async (date: string, language: Language): Promise<string[]> =>
    (await citationsOf(date).catch(() => [])).filter(([kind]) => kind !== 'psalm').map(([, citation]) => written(citation, language));

/** All passages of a day for a short look: of the psalm only its number, as "Psalm 67". */
export const passagesAtAGlance = async (date: string, language: Language): Promise<string[]> =>
    (await citationsOf(date).catch(() => [])).map(([kind, citation]) => written(kind === 'psalm' ? citation.replace(/:.*/, '') : citation, language));

/** Puts the books of the next days on the device, for someone who reads Daily Readings, and not with their mobile data. */
export async function keepWeekOfReadings(language: Language): Promise<void> {
    if (savesData() || usesMobileData()) return;
    const isReader = readJson<string[]>('dailyReadings_history', []).length > 0
        || Object.keys(localStorage).some((key) => /^dailyReadings_(completed|chunk_progress)_/.test(key));
    if (!isReader) return;
    const today = localISODate();
    const days = await Promise.all(Array.from({ length: DAYS_AHEAD + 1 }, (_, ahead) => citationsOf(addDays(today, ahead)).catch(() => [])));
    await keepBooks(days.flat().flatMap(([, citation]) => parseMassCitation(citation)).map(({ book }) => book), language);
}
