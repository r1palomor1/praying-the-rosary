import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCurrentJourney, pastJourneys, currentJourney, restoreBibleBackup } from '../services/bibleJourneys';
import { loadIntoStorage, readAllStorage } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';
import { archiveAndRestartBible, resetBibleProgress } from './useBibleProgress';

const at = (month: number, day: number) => vi.setSystemTime(new Date(2026, month - 1, day, 20));
const read = (days: number[], chapters: Record<string, string[]> = {}) => {
    localStorage.setItem('bible_completed_days', JSON.stringify(days));
    localStorage.setItem('bible_completed_chapters', JSON.stringify(chapters));
};

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    at(8, 1);
    localStorage.setItem('bible_start_date', '2026-08-01');
    return () => vi.useRealTimers();
});

describe('resetting the Bible', () => {
    it('keeps the copy it always made, and starts today', () => {
        read([1, 2, 3], { 4: ['Genesis 7'] });
        at(9, 1);
        expect(resetBibleProgress()).toBe(true);
        expect(readAllStorage()).toEqual({
            bible_start_date: '2026-09-01',
            bible_backup_start_date: '2026-08-01',
            bible_backup_days: '[1,2,3]',
            bible_backup_chapters: '{"4":["Genesis 7"]}',
            bible_backup_timestamp: new Date().toISOString(),
        });
    });

    it('a second reset keeps the days of the first one in the past journeys', () => {
        read([1, 2, 3], { 4: ['Genesis 7'] });
        at(9, 1);
        resetBibleProgress();
        read([1]);
        at(10, 1);
        resetBibleProgress();
        expect(localStorage.getItem('bible_backup_days')).toBe('[1]');
        expect(pastJourneys()).toMatchObject([{ start_date: '2026-08-01', completed_days: [1, 2, 3], completed_chapters: { 4: ['Genesis 7'] } }]);

        // Every journey can be continued again.
        restoreBibleBackup();
        expect(currentJourney()).toMatchObject({ start_date: '2026-09-01', completed_days: [1] });
        makeCurrentJourney(pastJourneys()[0]);
        expect(currentJourney()).toMatchObject({ start_date: '2026-08-01', completed_days: [1, 2, 3] });
    });

    it('three resets keep all three journeys', () => {
        for (const month of [9, 10, 11]) {
            read([month]);
            at(month, 1);
            resetBibleProgress();
        }
        expect(pastJourneys().map(({ start_date, completed_days }) => [start_date, ...completed_days])).toEqual([['2026-08-01', 9], ['2026-09-01', 10]]);
        expect(localStorage.getItem('bible_backup_days')).toBe('[11]');
    });

    it('resetting twice with nothing read in between changes neither the copy nor the past journeys', () => {
        read([1, 2, 3]);
        at(9, 1);
        resetBibleProgress();
        const before = readAllStorage();
        resetBibleProgress();
        read([]);
        resetBibleProgress();
        expect(readAllStorage()).toEqual(before);
    });

    it('a journey that only went on is not listed twice', () => {
        loadIntoStorage({ bible_backup_start_date: '2026-08-01', bible_backup_days: '[1,2]', bible_backup_chapters: '{}' });
        read([1, 2, 3]);
        resetBibleProgress();
        expect(pastJourneys()).toEqual([]);
    });

    it('finishing the Bible and starting again keeps an older copy too', () => {
        loadIntoStorage({ bible_backup_start_date: '2025-01-01', bible_backup_days: '[7]', bible_backup_chapters: '{}' });
        read([1, 2, 3]);
        archiveAndRestartBible();
        expect(pastJourneys()).toMatchObject([{ start_date: '2025-01-01', completed_days: [7] }]);
    });

    it('changes nothing when storage is full', () => {
        loadIntoStorage({ bible_backup_start_date: '2025-01-01', bible_backup_days: '[7]', bible_backup_chapters: '{}' });
        read([1, 2, 3]);
        const before = readAllStorage();
        (localStorage as MemoryStorage).quota = Object.entries(before).reduce((total, [key, value]) => total + key.length + value.length, 0);
        expect(resetBibleProgress()).toBe(false);
        expect(readAllStorage()).toEqual(before);
    });

    it('does not mix chapters of an older copy into the new one', () => {
        loadIntoStorage({ bible_backup_start_date: '2025-01-01', bible_backup_days: '[7]', bible_backup_chapters: '{"8":["Genesis 16"]}' });
        localStorage.setItem('bible_completed_days', '[1]');
        resetBibleProgress();
        expect(localStorage.getItem('bible_backup_chapters')).toBeNull();
        expect(pastJourneys()).toMatchObject([{ completed_days: [7], completed_chapters: { 8: ['Genesis 16'] } }]);
    });

    it('keeps the text of current days that cannot be read', () => {
        localStorage.setItem('bible_completed_days', '[1,2');
        resetBibleProgress();
        const copies = Object.entries(readAllStorage()).filter(([key]) => key.startsWith('bible_completed_days__unreadable_'));
        expect(copies.map(([, value]) => value)).toEqual(['[1,2']);
    });

    it('keeps the text of an older copy that cannot be read', () => {
        loadIntoStorage({ bible_backup_start_date: '2025-01-01', bible_backup_days: '[7,8' });
        read([1]);
        resetBibleProgress();
        const copies = Object.entries(readAllStorage()).filter(([key]) => key.startsWith('bible_backup_days__unreadable_'));
        expect(copies.map(([, value]) => value)).toEqual(['[7,8']);
    });
});
