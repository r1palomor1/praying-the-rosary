/**
 * What was read in Daily Readings, as it is stored. The voice goes on when its screen was left, so it writes here and not in
 * a component. Which parts and days were read is in dailyReadingsHistory.ts.
 */
import { readJson } from '../data-safety/safeStorage';
import { getDailyReadingChunks, placeInReading } from '../utils/bibleParser';
import { getReadingDays } from '../utils/dailyReadingsHistory';
import type { Language } from '../types';
import { hasWords } from '../utils/bibleReadings';
import { countWords } from '../bible/readingTime';
import type { Part } from './parts';

export interface ReadMarks {
    /** The ids of what was read. */
    ids: readonly string[];
    /** All of the day was read, whatever source it came from. */
    isWholeDay: boolean;
}

export const marksOf = (date: string): ReadMarks => ({ ids: readJson<string[]>(`dailyReadings_completed_${date}`, []), isWholeDay: getReadingDays().has(date) });
export const isPartRead = ({ ids, isWholeDay }: ReadMarks, id: string): boolean => isWholeDay || ids.includes(id);

export const isDayBegun = (date: string): boolean => marksOf(date).ids.length > 0 || Object.keys(localStorage).some((key) => key.startsWith(`dailyReadings_chunk_progress_${date}_`));

/** The last piece of this text that was heard, or -1. */
export function placeOf(date: string, { id, text }: Part, language: Language): number {
    const saved = Number.parseInt(localStorage.getItem(`dailyReadings_chunk_progress_${date}_${id}`) ?? '', 10);
    return Number.isNaN(saved) ? -1 : placeInReading(text, language, saved);
}

export function savePlace(date: string, id: string, piece: number): void {
    try {
        localStorage.setItem(`dailyReadings_chunk_progress_${date}_${id}`, String(piece));
    } catch (error) {
        console.warn('The place in a reading could not be saved:', error);
    }
}

export const clearPlace = (date: string, id: string): void => localStorage.removeItem(`dailyReadings_chunk_progress_${date}_${id}`);

/** How much of the day was read, from 0 to 100. With something missing it is never everything. */
export function progressOf(date: string, parts: readonly Part[], language: Language, marks: ReadMarks): number {
    if (marks.isWholeDay || (parts.length > 0 && parts.every(({ id }) => marks.ids.includes(id)))) return 100;
    let all = 0;
    let read = 0;
    for (const part of parts) {
        const count = getDailyReadingChunks(part.text, language).length;
        all += count;
        read += marks.ids.includes(part.id) ? count : placeOf(date, part, language) + 1;
    }
    return all === 0 ? 0 : Math.min(99, (read / all) * 100);
}

/** How many words are left to hear, or all of them when nothing is left. */
export function wordsToRead(date: string, parts: readonly Part[], language: Language, marks: ReadMarks): number {
    const wordsOf = (part: Part, from = 0) => getDailyReadingChunks(part.text, language).slice(from).reduce((sum, piece) => sum + countWords(piece), 0);
    const there = parts.filter(({ text }) => hasWords(text));
    const unread = there.filter(({ id }) => !isPartRead(marks, id));
    return unread.length === 0
        ? there.reduce((sum, part) => sum + wordsOf(part), 0)
        : unread.reduce((sum, part) => sum + wordsOf(part, placeOf(date, part, language) + 1), 0);
}
