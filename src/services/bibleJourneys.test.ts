import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';
import { archiveAndRestartBible, resetBibleProgress } from '../hooks/useBibleProgress';
import { choosePlan, currentJourney, makeCurrentJourney, pastJourneys, restoreBibleBackup } from './bibleJourneys';

const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const days = (last: number, first = 1) => Array.from({ length: last - first + 1 }, (_, index) => first + index);

/** Read 3 days since a reset; the copy from before it has 40 days. */
const afterReset = {
    bible_start_date: '2026-12-01',
    bible_completed_days: '[1,2,3]',
    bible_completed_chapters: '{"4":["Genesis 7"]}',
    bible_chapter_chunk_progress: '{"4_Genesis 8":2}',
    bible_backup_start_date: '2026-08-01',
    bible_backup_days: JSON.stringify(days(40)),
    bible_backup_chapters: '{"41":["Exodus 3"]}',
    bible_backup_timestamp: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Restore Bible Progress', () => {
    it('brings back the days from before the reset, and keeps the current ones in the past journeys', () => {
        loadIntoStorage(afterReset);
        expect(restoreBibleBackup()).toBe(true);
        expect(currentJourney()).toEqual({ start_date: '2026-08-01', completed_days: days(40), completed_chapters: { 41: ['Exodus 3'] } });
        expect(pastJourneys()).toMatchObject([{
            start_date: '2026-12-01', completed_days: [1, 2, 3], completed_chapters: { 4: ['Genesis 7'] }, chunk_progress: { '4_Genesis 8': 2 },
        }]);
        expect(Object.keys(readAllStorage()).filter((key) => key.startsWith('bible_backup_'))).toEqual([]);
    });

    it('the days read since the reset can be continued again', () => {
        loadIntoStorage(afterReset);
        restoreBibleBackup();
        expect(makeCurrentJourney(pastJourneys()[0])).toBe(true);
        for (const key of ['bible_start_date', 'bible_completed_days', 'bible_completed_chapters', 'bible_chapter_chunk_progress'] as const) {
            expect(localStorage.getItem(key), key).toBe(afterReset[key]);
        }
        expect(pastJourneys()).toMatchObject([{ start_date: '2026-08-01', completed_days: days(40) }]);
    });

    it('with nothing read since the reset, there is no empty past journey', () => {
        loadIntoStorage({ ...afterReset, bible_completed_days: '[]', bible_completed_chapters: '{}' });
        restoreBibleBackup();
        expect(pastJourneys()).toEqual([]);
        expect(localStorage.getItem('bible_journey_archive_v1')).toBeNull();
    });

    it('with the same start date it is one journey, so the days of both are kept', () => {
        loadIntoStorage({ ...afterReset, bible_start_date: '2026-08-01', bible_completed_days: '[50]' });
        restoreBibleBackup();
        expect(currentJourney().completed_days).toEqual([...days(40), 50]);
        expect(currentJourney().completed_chapters).toEqual({ 4: ['Genesis 7'], 41: ['Exodus 3'] });
        expect(pastJourneys()).toEqual([]);
    });

    it('keeps days a past journey with the same start date has', () => {
        loadIntoStorage({ ...afterReset, bible_journey_archive_v1: JSON.stringify([{ start_date: '2026-08-01', completed_days: [60], completed_chapters: {}, archived_at: 'x' }]) });
        restoreBibleBackup();
        expect(currentJourney().completed_days).toEqual([...days(40), 60]);
        expect(pastJourneys().map(({ start_date }) => start_date)).toEqual(['2026-12-01']);
    });

    it('changes nothing when storage is full', () => {
        loadIntoStorage(afterReset);
        const before = readAllStorage();
        // Room for exactly what is stored now, and keeping both journeys needs a little more.
        const used = Object.entries(before).reduce((total, [key, value]) => total + key.length + value.length, 0);
        (localStorage as MemoryStorage).quota = used;
        expect(restoreBibleBackup()).toBe(false);
        expect(readAllStorage()).toEqual(before);
    });

    it('keeps a copy of current days that cannot be read', () => {
        loadIntoStorage({ ...afterReset, bible_completed_days: '[1,2,3' });
        restoreBibleBackup();
        expect(stored('bible_completed_days')).toEqual(days(40));
        const copies = Object.entries(readAllStorage()).filter(([key]) => key.startsWith('bible_completed_days__unreadable_'));
        expect(copies.map(([, value]) => value)).toEqual(['[1,2,3']);
    });
});

describe('past journeys', () => {
    it('switching there and back again changes nothing', () => {
        loadIntoStorage(storageDumps.heavyUser);
        localStorage.setItem('bible_journey_archive_v1', JSON.stringify([{ start_date: '2025-01-01', completed_days: [1, 2], completed_chapters: {}, archived_at: '2025-06-01T00:00:00.000Z' }]));
        const before = currentJourney();
        makeCurrentJourney(pastJourneys()[0]);
        expect(currentJourney().completed_days).toEqual([1, 2]);
        expect(pastJourneys()).toMatchObject([before]);
        makeCurrentJourney(pastJourneys()[0]);
        expect(currentJourney()).toEqual(before);
        expect(pastJourneys()).toMatchObject([{ start_date: '2025-01-01', completed_days: [1, 2] }]);
    });

    it('tells the Bible screens, after the change', () => {
        loadIntoStorage(afterReset);
        const heard: string[] = [];
        const listen = (event: Event) => heard.push(`${event.type} ${localStorage.getItem('bible_start_date')}`);
        ['bible-progress-updated', 'bible-start-date-changed'].forEach((name) => window.addEventListener(name, listen, { once: true }));
        restoreBibleBackup();
        expect(heard).toEqual(['bible-progress-updated 2026-08-01', 'bible-start-date-changed 2026-08-01']);
    });
});

describe('choosing a plan', () => {
    const onlyTheBible = () => Object.fromEntries(Object.entries(readAllStorage()).filter(([key]) => key.startsWith('bible_')).sort());
    const begin = (last: number) => loadIntoStorage({ bible_start_date: '2027-01-01', bible_completed_days: JSON.stringify(days(last)), bible_completed_chapters: '{"41":["Genesis 1"]}', bible_chapter_chunk_progress: '{"41_Genesis 2":3}' });

    it('keeps the first nine days, the start date and the place in a chapter', () => {
        begin(9);
        expect(choosePlan('gospel-2027')).toBe(true);
        expect(localStorage.getItem('bible_plan')).toBe('gospel-2027');
        expect(currentJourney()).toMatchObject({ start_date: '2027-01-01', completed_days: days(9), chunk_progress: { '41_Genesis 2': 3 } });
        expect(pastJourneys()).toEqual([]);
    });

    it('the first plan is saved as before there was a choice, and no day of it is lost', () => {
        begin(60);
        choosePlan('gospel-2027');
        expect(currentJourney().completed_days).not.toEqual(days(60));
        choosePlan('first');
        expect(localStorage.getItem('bible_plan')).toBeNull();
        expect(currentJourney().completed_days).toEqual(days(60));
    });

    it('choosing the same plan again changes nothing', () => {
        loadIntoStorage(storageDumps.heavyUser);
        const before = onlyTheBible();
        choosePlan('first');
        expect(onlyTheBible()).toEqual(before);
    });

    it('changes nothing when storage is full', () => {
        begin(60);
        const before = readAllStorage();
        (localStorage as MemoryStorage).quota = Object.entries(before).reduce((total, [key, value]) => total + key.length + value.length, 0);
        expect(choosePlan('gospel-2027')).toBe(false);
        expect(readAllStorage()).toEqual(before);
    });

    it('stays chosen after a reset, and the days from before come back in their own plan', () => {
        begin(9);
        choosePlan('gospel-2027');
        localStorage.setItem('bible_completed_days', JSON.stringify(days(30)));
        resetBibleProgress();
        expect(currentJourney()).toMatchObject({ completed_days: [], plan: 'gospel-2027' });
        choosePlan('first');
        restoreBibleBackup();
        expect(currentJourney()).toMatchObject({ start_date: '2027-01-01', completed_days: days(30), plan: 'gospel-2027' });
        expect(Object.keys(readAllStorage()).filter((key) => key.startsWith('bible_backup_'))).toEqual([]);
    });

    it('a finished year can be opened again in its plan', () => {
        begin(365);
        localStorage.setItem('bible_plan', 'gospel-2027');
        archiveAndRestartBible();
        choosePlan('first');
        restoreBibleBackup();
        expect(currentJourney()).toMatchObject({ completed_days: days(365), plan: 'gospel-2027' });
        localStorage.setItem('bible_start_date', '2027-01-01');
        makeCurrentJourney({ start_date: '2025-01-01', completed_days: [1], completed_chapters: {}, archived_at: '' });
        expect(currentJourney().plan).toBeUndefined();
        expect(pastJourneys()).toMatchObject([{ start_date: '2027-01-01', plan: 'gospel-2027' }]);
        makeCurrentJourney(pastJourneys()[0]);
        expect(currentJourney()).toMatchObject({ completed_days: days(365), plan: 'gospel-2027' });
    });
});
