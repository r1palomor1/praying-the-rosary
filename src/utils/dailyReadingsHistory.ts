/** Which readings of Daily Readings were read, and on which days all of them were. */
import { readJson, writeJson } from '../data-safety/safeStorage';
import { storeAll } from '../data-safety/storeAll';
import { diffDays, localISODate } from './dates';

/** Sent on `window` after something was marked. The detail holds the `date`, and all ids `completed` on it. */
export const READINGS_CHANGED_EVENT = 'dailyReading:readingComplete';

const HISTORY_KEY = 'dailyReadings_history';
const POSITION_KEY = /^dailyReadings_chunk_progress_(\d{4}-\d{2}-\d{2})_/;
const POSITION_DAYS = 30;

/** What was loaded for a day. */
export interface LoadedDay {
    /** YYYY-MM-DD */
    date: string;
    /** One for each reading. Empty when the readings could not be loaded. */
    readingIds: string[];
    hasReflection: boolean;
}

/** The days on which everything was read. */
export const getReadingDays = (): Set<string> => new Set(readJson<string[]>(HISTORY_KEY, []));

/**
 * Marks something as read, and the day too once nothing of it is left. Returns all that was read that day.
 * The words of the Pope alone are not the readings of the day, so without readings it does not count.
 */
export function markReadingsRead({ date, readingIds, hasReflection }: LoadedDay, ids: string[]): string[] {
    const completed = [...new Set([...readJson<string[]>(`dailyReadings_completed_${date}`, []), ...ids])];
    writeJson(`dailyReadings_completed_${date}`, completed);

    const all = hasReflection ? [...readingIds, 'reflection'] : readingIds;
    const days = getReadingDays();
    if (readingIds.length > 0 && all.every((id) => completed.includes(id)) && !days.has(date)) {
        writeJson(HISTORY_KEY, [...days, date].sort());
    }
    window.dispatchEvent(new CustomEvent(READINGS_CHANGED_EVENT, { detail: { date, completed } }));
    return completed;
}

/** Removes only the positions inside readings of more than 30 days ago. What was read is never removed. Never throws. */
export function cleanOldReadingPositions(today = localISODate()): void {
    try {
        const old = Object.keys(localStorage).filter((key) => {
            const date = POSITION_KEY.exec(key)?.[1];
            return date !== undefined && diffDays(date, today) > POSITION_DAYS;
        });
        storeAll(Object.fromEntries(old.map((key) => [key, null])));
    } catch (error) {
        console.error('Old reading positions could not be removed:', error);
    }
}
