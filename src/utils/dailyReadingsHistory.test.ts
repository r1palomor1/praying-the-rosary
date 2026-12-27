import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readEverything } from '../data-safety/storeAll';
import { BackupManager } from './backupManager';
import { READINGS_CHANGED_EVENT, cleanOldReadingPositions, getReadingDays, markReadingsRead } from './dailyReadingsHistory';
import { addDays, localISODate, parseLocalDate } from './dates';

const DAY = '2026-12-23';
const day = (readings = 2, hasReflection = true, date = DAY) => ({ date, readingIds: Array.from({ length: readings }, (_, i) => `usccb-${i}`), hasReflection });
const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const history = () => read('dailyReadings_history');

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe('reading a day', () => {
    it('is in the history once its last part was read, in any order', () => {
        for (const order of [['usccb-0', 'usccb-1', 'reflection'], ['reflection', 'usccb-1', 'usccb-0']]) {
            localStorage.clear();
            expect(markReadingsRead(day(), [order[0]])).toEqual([order[0]]);
            markReadingsRead(day(), [order[1]]);
            expect(history()).toBeNull();
            markReadingsRead(day(), [order[2]]);
            expect(history()).toEqual([DAY]);
            expect(read(`dailyReadings_completed_${DAY}`)).toEqual(order);
        }
    });

    it('counts without the reflection when that did not load, but never with the reflection alone', () => {
        markReadingsRead(day(0), ['reflection']);
        expect(read(`dailyReadings_completed_${DAY}`)).toEqual(['reflection']);
        expect(history()).toBeNull();
        markReadingsRead(day(1, false), ['usccb-0']);
        expect(history()).toEqual([DAY]);
    });

    it('is there once, among the others in order, and nothing that was stored is lost', () => {
        localStorage.setItem('dailyReadings_history', '["2026-12-20","2026-12-25"]');
        localStorage.setItem(`dailyReadings_completed_${DAY}`, '["usccb-7"]');
        for (let time = 0; time < 2; time++) markReadingsRead(day(1), ['usccb-0', 'reflection']);
        expect(history()).toEqual(['2026-12-20', DAY, '2026-12-25']);
        expect(read(`dailyReadings_completed_${DAY}`)).toEqual(['usccb-7', 'usccb-0', 'reflection']);
        expect(getReadingDays()).toEqual(new Set(['2026-12-20', DAY, '2026-12-25']));
    });

    it('tells the screens which day it was', () => {
        const heard: unknown[] = [];
        const listen = (event: Event) => heard.push((event as CustomEvent).detail);
        window.addEventListener(READINGS_CHANGED_EVENT, listen);
        markReadingsRead(day(), ['usccb-1']);
        window.removeEventListener(READINGS_CHANGED_EVENT, listen);
        expect(heard).toEqual([{ date: DAY, completed: ['usccb-1'] }]);
    });

    it('goes on when what is stored cannot be read, and keeps a copy of it', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem('dailyReadings_history', '["2026-12-2');
        markReadingsRead(day(1, false), ['usccb-0']);
        expect(history()).toEqual([DAY]);
        expect(Object.entries(readEverything()).filter(([key]) => key.startsWith('dailyReadings_history__unreadable_')).map(([, value]) => value)).toEqual(['["2026-12-2']);
    });
});

describe('positions inside a reading', () => {
    const position = (date: string) => `dailyReadings_chunk_progress_${date}_usccb-1`;

    it('are removed when the reading is more than 30 days old, and nothing else is', () => {
        const kept = {
            [position(DAY)]: '3', [position(addDays(DAY, -30))]: '3', [position(addDays(DAY, 5))]: '1',
            [`dailyReadings_completed_${addDays(DAY, -400)}`]: '["usccb-0"]', dailyReadings_history: '["2020-01-01"]',
            sermonAI_chunk_progress_2020: '4', bible_chapter_chunk_progress: '{"1":{}}', rosary_start_date: '2020-01-01',
        };
        for (const [key, value] of Object.entries({ ...kept, [position(addDays(DAY, -31))]: '3', [position('2025-01-01')]: '0' })) localStorage.setItem(key, value);
        cleanOldReadingPositions(DAY);
        expect(readEverything()).toEqual(kept);
    });

    it('a failure never stops the app', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem(position('2025-01-01'), '1');
        const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('no'); });
        expect(() => cleanOldReadingPositions(DAY)).not.toThrow();
        remove.mockRestore();
    });
});

it('60 days in a row: every one of them is kept, is in an export, and comes back from it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const days = Array.from({ length: 60 }, (_, i) => addDays('2026-10-15', i));
    for (const date of days) {
        vi.setSystemTime(parseLocalDate(date).getTime() + 20 * 3_600_000);
        expect(localISODate()).toBe(date);
        cleanOldReadingPositions();
        localStorage.setItem(`dailyReadings_chunk_progress_${date}_usccb-0`, '2');
        for (const id of ['usccb-0', 'usccb-1', 'reflection']) markReadingsRead(day(2, true, date), [id]);
    }
    const completed = () => days.filter((date) => read(`dailyReadings_completed_${date}`)?.length === 3);
    expect(completed()).toEqual(days);
    expect(history()).toEqual(days);
    expect(Object.keys(localStorage).filter((key) => key.startsWith('dailyReadings_chunk_progress_'))).toHaveLength(31);

    const { data } = JSON.parse(await BackupManager.exportData());
    expect(data.dailyReadings_history).toEqual(days);
    expect(days.filter((date) => data[`dailyReadings_completed_${date}`]?.length === 3)).toEqual(days);
});
