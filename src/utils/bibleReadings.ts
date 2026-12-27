/**
 * The readings of one day of Bible in a Year, as they were loaded.
 *
 * A text that is not there stays marked as missing. It is never replaced by words that say so,
 * because everything in a text is read aloud and then counts as read.
 */
import type { Language } from '../types';
import { bibleBookNames } from './bibleBooks';
import { getChapterChunks, type Chapter } from './bibleParser';
import { fetchJson } from './fetchJson';

export interface BibleDay {
    day: number;
    period: string;
    first_reading: string;
    second_reading: string | null;
    psalm_proverbs: string;
}

interface AskedReading {
    title: string;
    citation: string;
}
export type BibleReading = AskedReading & ({ status: 'ok'; text: string } | { status: 'failed' });

/** One chapter of a reading. `text` is null when it could not be loaded. */
export interface ReadingPart {
    title: string;
    text: string | null;
}

const TIME_LIMIT_MS = 20_000;

/** The server sends this in place of a chapter it does not have, as if all had gone well. Until Phase 4.2. */
const NOT_THERE = 'Text unavailable.';

/** Something that can be read aloud: more than numbers and signs. */
export const hasWords = (text: string | null | undefined): text is string => /\p{L}/u.test(text ?? '');

const textOrNull = (text: string) => (hasWords(text) && text !== NOT_THERE ? text : null);

export function partsOf(reading: BibleReading): ReadingPart[] {
    if (reading.status === 'failed') return [{ title: reading.citation, text: null }];
    const chapters = !reading.text.includes('###') ? [] : reading.text.split('###').flatMap((block) => {
        const [heading, ...lines] = block.trim().split('\n');
        const title = heading.trim().replace(/(Chapter|Capítulo)\s+/i, '');
        return title ? [{ title, text: textOrNull(lines.join('\n').trim()) }] : [];
    });
    return chapters.length > 0 ? chapters : [{ title: reading.citation || reading.title, text: textOrNull(reading.text.trim()) }];
}

/** Only what can be read. */
export const chaptersOf = (reading: BibleReading): Chapter[] =>
    partsOf(reading).flatMap(({ title, text }) => (text === null ? [] : [{ title, text }]));

/** The plan names its readings in English: "2 Kings 4" is "2 Reyes 4" in Spanish. */
export const nameOfReading = (citation: string, language: Language): string =>
    language === 'es' ? citation.replace(/(?:[123] )?[A-Z][a-z]+(?: of Solomon)?/g, (book) => bibleBookNames[book] ?? book) : citation;

/** Every reading of the day is there, with all its chapters. */
export const isWhole = (readings: readonly BibleReading[]): boolean =>
    readings.length > 0 && readings.every((reading) => partsOf(reading).every(({ text }) => text !== null));

/** Never fails: what could not be loaded says so in its status. */
export async function loadBibleReading(api: string, { title, citation }: AskedReading, language: Language): Promise<BibleReading> {
    try {
        const { text } = await fetchJson<{ text?: string | null }>(`${api}/bible?citation=${encodeURIComponent(citation)}&lang=${language}&v=layout_v3`, TIME_LIMIT_MS);
        const reading: BibleReading = { status: 'ok', title, citation, text: text ?? '' };
        if (chaptersOf(reading).length > 0) return reading;
        console.warn(`${citation} is not there`);
    } catch (error) {
        console.warn(`${citation} could not be loaded:`, error);
    }
    return { status: 'failed', title, citation };
}

export function loadBibleDay(
    api: string, day: BibleDay, language: Language, titles: { firstReading: string; secondReading: string; psalmProverbs: string },
): Promise<BibleReading[]> {
    const asked = [
        { title: titles.firstReading, citation: day.first_reading },
        ...(day.second_reading ? [{ title: titles.secondReading, citation: day.second_reading }] : []),
        { title: titles.psalmProverbs, citation: day.psalm_proverbs },
    ];
    return Promise.all(asked.map((reading) => loadBibleReading(api, reading, language)));
}

/**
 * How much of the day was read, in percent. `lastPartOf` gives the last part heard of a chapter, or -1.
 * With something missing it never comes to 100.
 */
export function progressOfDay(readings: readonly BibleReading[], isRead: (chapter: string) => boolean, lastPartOf: (chapter: string) => number): number {
    let all = 0;
    let read = 0;
    for (const { title, text } of readings.flatMap(chaptersOf)) {
        const count = getChapterChunks(text).length;
        all += count;
        read += isRead(title) ? count : Math.min(lastPartOf(title) + 1, count);
    }
    if (all === 0) return 0;
    const percent = (read / all) * 100;
    return isWhole(readings) ? percent : Math.min(percent, 99);
}
