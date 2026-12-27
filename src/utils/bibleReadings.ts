/**
 * The readings of one day of Bible in a Year, as they were loaded.
 *
 * A text that is not there stays marked as missing. It is never replaced by words that say so,
 * because everything in a text is read aloud and then counts as read.
 */
import { getPassage } from '../services/bibleText';
import type { Language } from '../types';
import { bibleBookNames } from './bibleBooks';
import { getChapterChunks, placeIn, type Chapter } from './bibleParser';
import { plainText } from './biblePassage';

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
export type BibleReading = AskedReading & ({ status: 'ok'; chapters: Chapter[] } | { status: 'failed' });

/** One chapter of a reading. `text` is null when it could not be loaded. */
export interface ReadingPart {
    title: string;
    text: string | null;
}

/** Something that can be read aloud: more than numbers and signs. */
export const hasWords = (text: string | null | undefined): text is string => /\p{L}/u.test(text ?? '');

/** Only what can be read. */
export const chaptersOf = (reading: BibleReading): Chapter[] => (reading.status === 'ok' ? reading.chapters : []);

export const partsOf = (reading: BibleReading): ReadingPart[] => (reading.status === 'ok' ? reading.chapters : [{ title: reading.citation, text: null }]);

/** The plan names its readings in English: "2 Kings 4" is "2 Reyes 4" in Spanish. */
export const nameOfReading = (citation: string, language: Language): string =>
    language === 'es' ? citation.replace(/(?:[123] )?[A-Z][a-z]+(?: of Solomon)?/g, (book) => bibleBookNames[book] ?? book) : citation;

/** Every reading of the day is there. */
export const isWhole = (readings: readonly BibleReading[]): boolean => readings.length > 0 && readings.every(({ status }) => status === 'ok');

/** Never fails: what could not be loaded says so in its status. */
export async function loadBibleReading({ title, citation }: AskedReading, language: Language): Promise<BibleReading> {
    try {
        const passage = await getPassage(citation, language);
        return { status: 'ok', title, citation, chapters: passage.map(({ title, paragraphs }) => ({ title, text: plainText(paragraphs) })) };
    } catch (error) {
        console.warn(`${citation} could not be loaded:`, error);
        return { status: 'failed', title, citation };
    }
}

export function loadBibleDay(
    day: BibleDay, language: Language, titles: { firstReading: string; secondReading: string; psalmProverbs: string },
): Promise<BibleReading[]> {
    const asked = [
        { title: titles.firstReading, citation: day.first_reading },
        ...(day.second_reading ? [{ title: titles.secondReading, citation: day.second_reading }] : []),
        { title: titles.psalmProverbs, citation: day.psalm_proverbs },
    ];
    return Promise.all(asked.map((reading) => loadBibleReading(reading, language)));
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
        read += isRead(title) ? count : placeIn(text, lastPartOf(title)) + 1;
    }
    if (all === 0) return 0;
    const percent = (read / all) * 100;
    return isWhole(readings) ? percent : Math.min(percent, 99);
}
