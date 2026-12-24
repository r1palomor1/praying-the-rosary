import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROGRESS_ARCHIVE_KEY } from '../data-safety/keyRegistry';
import { readAllStorage } from '../test/fixtures';
import { addDays, localISODate, utcISODate } from './dates';
import {
    archivePrayerProgress, clearPrayerProgress, hasValidPrayerProgress, hideArchivedProgress, loadPrayerProgress, loadProgressArchive,
    prayerProgressKeys, progressTime, savePrayerProgress,
} from './storage';

const GLORIOUS = 'rosary_prayer_progress_glorious';

const save = (currentStepIndex: number, mysteryType = 'glorious') => savePrayerProgress({ mysteryType, currentStepIndex, language: 'en' });
/** What versions before Phase 1.2 wrote: the UTC day, and no time. */
const saveWithOldVersion = (currentStepIndex: number) =>
    localStorage.setItem(GLORIOUS, JSON.stringify({ mysteryType: 'glorious', currentStepIndex, date: utcISODate(), language: 'en' }));
/** Local wall-clock time in December 2026. */
const at = (day: number, hour: number, minute = 0) => vi.setSystemTime(new Date(2026, 11, day, hour, minute));

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(23, 10);
});
afterEach(() => vi.useRealTimers());

describe('progress saved today', () => {
    it('is stored with the local day and the time', () => {
        at(23, 23, 50);
        save(40);
        expect(JSON.parse(localStorage.getItem(GLORIOUS)!)).toEqual({
            mysteryType: 'glorious', currentStepIndex: 40, language: 'en', date: '2026-12-23', savedAt: Date.now(),
        });
    });

    it('is valid all day on this clock, and no longer after midnight', () => {
        at(23, 0, 1);
        save(40);
        for (const [hour, minute] of [[0, 1], [17, 59], [18, 0], [19, 10], [23, 59]]) {
            at(23, hour, minute);
            expect(hasValidPrayerProgress('glorious'), `${hour}:${minute}`).toBe(true);
        }
        at(24, 0, 1);
        expect(hasValidPrayerProgress('glorious')).toBe(false);
    });

    it('saved by the older version still resumes at once, at any hour', () => {
        for (let hour = 0; hour < 24; hour++) {
            at(23, hour, 30);
            saveWithOldVersion(14);
            expect(hasValidPrayerProgress('glorious'), `${hour}:30`).toBe(true);
            expect(loadPrayerProgress('glorious')?.currentStepIndex).toBe(14);
        }
    });

    it('saved by the older version two days ago does not', () => {
        at(21, 12);
        saveWithOldVersion(14);
        at(23, 12);
        expect(hasValidPrayerProgress('glorious')).toBe(false);
    });

    it('older progress without a time counts as the end of its day, never the future', () => {
        const entry = { mysteryType: 'glorious', currentStepIndex: 3, language: 'en' };
        expect(progressTime({ ...entry, date: '2026-12-20' })).toBe(Date.parse('2026-12-21T00:00:00Z') - 1);
        expect(progressTime({ ...entry, date: addDays(localISODate(), 1) })).toBe(Date.now());
    });
});

describe('an unfinished prayer from an earlier day', () => {
    it('is archived when a new one begins, and only the first time', () => {
        at(23, 23, 50);
        save(40);
        const lastNight = loadPrayerProgress('glorious')!;
        at(24, 8);
        save(1);
        save(2);
        expect(loadProgressArchive()).toEqual({ glorious: lastNight });
        expect(loadPrayerProgress('glorious')).toMatchObject({ currentStepIndex: 2 });
        expect(loadPrayerProgress('glorious')).not.toHaveProperty('carriedFrom');
    });

    it('is archived too when the older version saved it', () => {
        at(21, 12);
        saveWithOldVersion(14);
        at(23, 12);
        save(1);
        expect(loadProgressArchive().glorious).toMatchObject({ currentStepIndex: 14 });
    });

    it('going back on the same day archives nothing', () => {
        save(40);
        save(39);
        expect(localStorage.getItem(PROGRESS_ARCHIVE_KEY)).toBeNull();
    });

    it('goes on after midnight as the same prayer, and remembers when it was from', () => {
        at(23, 23, 59);
        save(40);
        const before = Date.now();
        at(24, 0, 1);
        save(41);
        save(42);
        expect(loadPrayerProgress('glorious')).toMatchObject({ currentStepIndex: 42, date: '2026-12-24', carriedFrom: before });
        expect(localStorage.getItem(PROGRESS_ARCHIVE_KEY)).toBeNull();
    });

    it('left at the first step is not mistaken for the new one', () => {
        save(1);
        at(24, 8);
        save(1);
        save(2);
        expect(loadPrayerProgress('glorious')).not.toHaveProperty('carriedFrom');
    });
});

describe('clearing progress', () => {
    const fill = () => {
        save(5, 'joyful');
        save(6, 'glorious');
        save(7, 'sacred_prayers');
        archivePrayerProgress(loadPrayerProgress('joyful')!);
        archivePrayerProgress(loadPrayerProgress('glorious')!);
        localStorage.setItem('rosary_prayer_progress', '{"mysteryType":"joyful","currentStepIndex":1,"date":"2025-01-01","language":"en"}');
        localStorage.setItem(`${GLORIOUS}__unreadable_1`, '{"broken');
        localStorage.setItem('rosary_prayer_history', '[]');
    };

    it('of everything keeps the archive, damaged copies and the history', () => {
        fill();
        expect(prayerProgressKeys().sort()).toEqual([
            'rosary_prayer_progress', GLORIOUS, 'rosary_prayer_progress_joyful', 'rosary_prayer_progress_sacred_prayers',
        ].sort());
        clearPrayerProgress();
        expect(Object.keys(readAllStorage()).sort()).toEqual(['rosary_prayer_history', `${GLORIOUS}__unreadable_1`, PROGRESS_ARCHIVE_KEY].sort());
        expect(loadProgressArchive()).toMatchObject({
            joyful: { currentStepIndex: 5, hidden: true },
            glorious: { currentStepIndex: 6, hidden: true },
        });
    });

    it('of one mystery leaves the others alone', () => {
        fill();
        clearPrayerProgress('glorious');
        expect(loadPrayerProgress('glorious')).toBeNull();
        expect(loadPrayerProgress('joyful')).toMatchObject({ currentStepIndex: 5 });
        expect(loadProgressArchive().glorious.hidden).toBe(true);
        expect(loadProgressArchive().joyful.hidden).toBeUndefined();
    });

    it('writes nothing when there is nothing archived', () => {
        hideArchivedProgress();
        clearPrayerProgress();
        expect(readAllStorage()).toEqual({});
    });
});
