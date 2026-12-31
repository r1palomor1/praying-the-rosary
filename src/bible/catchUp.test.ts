import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentJourney, choosePlan, makeCurrentJourney, pastJourneys, restoreBibleBackup } from '../services/bibleJourneys';
import { importBackup, undoLastImport } from '../services/importBackup';
import { resetBibleProgress } from '../hooks/useBibleProgress';
import { loadIntoStorage, readAllStorage } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';
import { BackupManager } from '../utils/backupManager';
import { catchUpFrom, goOnWithToday, moveOf, movePlan, readMissedFirst } from './catchUp';

const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const START = '2027-01-01';
/** Day 12. Days 1 to 6 and day 9 were read, and a chapter of day 7. */
const BEHIND = { bible_start_date: START, bible_completed_days: JSON.stringify([...upTo(6), 9]), bible_completed_chapters: '{"7":["Genesis 14"]}', bible_plan: 'gospel-2027' };
const from = () => catchUpFrom(localStorage.getItem('bible_catch_up'), localStorage.getItem('bible_start_date'));
/** Everything that says what was read. */
const read = () => [localStorage.getItem('bible_completed_days'), localStorage.getItem('bible_completed_chapters'), localStorage.getItem('bible_plan')];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 12, 9));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    loadIntoStorage(BEHIND);
    return () => vi.useRealTimers();
});

describe('the place in the plan from which days are counted', () => {
    it('only belongs to the start date it was chosen with', () => {
        const saved = JSON.stringify({ start_date: START, from_day: 12 });
        expect(catchUpFrom(saved, START)).toBe(12);
        expect(catchUpFrom(saved, '2027-01-06')).toBeNull();
        expect(catchUpFrom(saved, null)).toBeNull();
    });

    it('is nothing when it cannot be read', () => {
        for (const saved of [null, '', '{', '[]', '7', 'null', `{"start_date":"${START}"}`, `{"start_date":"${START}","from_day":"12"}`, `{"start_date":"${START}","from_day":0}`, `{"start_date":"${START}","from_day":366}`, `{"start_date":"${START}","from_day":1.5}`]) {
            expect(catchUpFrom(saved, START), String(saved)).toBeNull();
        }
    });
});

describe('Catch up', () => {
    it('"Go on with today" counts from today, and changes nothing that was read', () => {
        const before = readAllStorage();
        const undo = goOnWithToday();
        expect(from()).toBe(12);
        const { bible_catch_up, ...rest } = readAllStorage();
        expect(JSON.parse(bible_catch_up)).toEqual({ start_date: START, from_day: 12 });
        expect(rest).toEqual(before);
        undo?.();
        expect(readAllStorage()).toEqual(before);
    });

    it('"Read the missed days first" is as it was before', () => {
        const before = readAllStorage();
        goOnWithToday();
        const undo = readMissedFirst();
        expect(readAllStorage()).toEqual(before);
        undo?.();
        expect(from()).toBe(12);
    });

    it('"Move my plan": today is the first day that was not read', () => {
        const before = readAllStorage();
        expect(moveOf({ startDate: START, completedDays: [...upTo(6), 9], today: '2027-01-12' })).toEqual({ day: 7, start: '2027-01-06', end: '2028-01-05', later: 5 });
        const kept = read();
        const undo = movePlan();
        expect(localStorage.getItem('bible_start_date')).toBe('2027-01-06');
        expect(from()).toBeNull();
        expect(read()).toEqual(kept);
        undo?.();
        expect(readAllStorage()).toEqual(before);
    });

    it('moving the plan ends "Go on with today", and Undo brings it back', () => {
        goOnWithToday();
        const undo = movePlan();
        expect(localStorage.getItem('bible_catch_up')).toBeNull();
        undo?.();
        expect(from()).toBe(12);
    });

    it('the plan is not moved when nothing is open before today, or when there is no start', () => {
        expect(moveOf({ startDate: START, completedDays: upTo(11), today: '2027-01-12' })).toBeNull();
        expect(moveOf({ startDate: START, completedDays: upTo(20), today: '2027-01-12' })).toBeNull();
        expect(moveOf({ startDate: null, completedDays: [], today: '2027-01-12' })).toBeNull();
        expect(moveOf({ startDate: START, completedDays: upTo(365), today: '2028-03-01' })).toBeNull();
    });

    it('a plan that stopped long ago can be moved too', () => {
        expect(moveOf({ startDate: '2025-06-01', completedDays: upTo(200), today: '2027-01-12' })).toMatchObject({ day: 201, start: '2026-06-26' });
    });

    it('what was read since the choice stays when it is undone', () => {
        const undo = goOnWithToday();
        localStorage.setItem('bible_completed_days', JSON.stringify([...upTo(6), 9, 12]));
        undo?.();
        expect(localStorage.getItem('bible_completed_days')).toBe(JSON.stringify([...upTo(6), 9, 12]));
        expect(from()).toBeNull();
    });

    it('when storage is full nothing is changed, and it says so', () => {
        const before = readAllStorage();
        (localStorage as MemoryStorage).quota = Object.entries(before).reduce((total, [key, value]) => total + key.length + value.length, 0);
        expect(goOnWithToday()).toBeNull();
        expect(readAllStorage()).toEqual(before);
    });

    it('tells the screens', () => {
        const heard = vi.fn();
        window.addEventListener('bible-start-date-changed', heard);
        goOnWithToday();
        movePlan();
        expect(heard).toHaveBeenCalledTimes(2);
        window.removeEventListener('bible-start-date-changed', heard);
    });
});

describe('"Go on with today" belongs to its journey', () => {
    beforeEach(() => void goOnWithToday());

    it('a reset ends it', () => {
        resetBibleProgress();
        expect(localStorage.getItem('bible_catch_up')).toBeNull();
        restoreBibleBackup();
        expect(currentJourney()).toMatchObject({ start_date: START, completed_days: [...upTo(6), 9] });
    });

    it('it stays with another plan, and goes with its journey to the past journeys and back', () => {
        choosePlan('first');
        expect(from()).toBe(12);
        choosePlan('gospel-2027');
        expect(from()).toBe(12);

        makeCurrentJourney({ start_date: '2026-02-01', completed_days: [1, 2], completed_chapters: {}, archived_at: '' });
        expect(localStorage.getItem('bible_catch_up')).toBeNull();
        makeCurrentJourney(pastJourneys().find(({ start_date }) => start_date === START)!);
        expect(from()).toBe(12);
    });

    it('it is in the backup, and comes to a new phone', async () => {
        const file = JSON.parse(await BackupManager.exportData());
        for (const mode of ['merge', 'replace'] as const) {
            localStorage.clear();
            await importBackup(file, { mode, sections: ['bible'] });
            expect(from(), mode).toBe(12);
            expect(undoLastImport()).toBe(true);
            expect(localStorage.getItem('bible_catch_up'), mode).toBeNull();
        }
    });

    it('a backup without it, from before, takes nothing away', async () => {
        const file = JSON.parse(await BackupManager.exportData());
        delete file.data.bible_catch_up;
        for (const mode of ['merge', 'replace'] as const) {
            await importBackup(file, { mode, sections: ['bible'] });
            expect(from(), mode).toBe(12);
        }
    });

    it('a choice made after an import stays when the import is undone', async () => {
        const file = JSON.parse(await BackupManager.exportData());
        file.data.bible_completed_days = upTo(8);
        await importBackup(file, { mode: 'merge', sections: ['bible'] });
        readMissedFirst();
        expect(undoLastImport()).toBe(true);
        expect(from()).toBeNull();
        expect(currentJourney().completed_days).toEqual([...upTo(6), 9]);
    });

    it('the other journey of a file brings its own place', async () => {
        const file = JSON.parse(await BackupManager.exportData());
        localStorage.clear();
        loadIntoStorage({ bible_start_date: '2026-02-01', bible_completed_days: '[1,2]' });
        await importBackup(file, { mode: 'merge', sections: ['bible'], bible: 'backup' });
        expect(from()).toBe(12);
        expect(undoLastImport()).toBe(true);
        expect(localStorage.getItem('bible_catch_up')).toBeNull();
        expect(localStorage.getItem('bible_start_date')).toBe('2026-02-01');
    });
});
