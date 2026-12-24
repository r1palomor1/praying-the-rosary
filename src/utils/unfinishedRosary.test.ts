import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MysterySetType } from '../types';
import { PrayerFlowEngine } from './prayerFlowEngine';
import { clearPrayerProgress, hasValidPrayerProgress, loadPrayerProgress, loadProgressArchive, savePrayerProgress } from './storage';
import {
    continueUnfinishedRosary, declineUnfinishedRosary, findUnfinishedRosary, isCarriedOver, partOfRosary, putAwayOtherMysteries,
} from './unfinishedRosary';

const LAST_STEP = new PrayerFlowEngine('glorious', 'en').getTotalSteps() - 1;
const STEP = 40;

const save = (currentStepIndex: number, mysteryType: MysterySetType = 'glorious') =>
    savePrayerProgress({ mysteryType, currentStepIndex, language: 'en' });
/** Local wall-clock time in December 2026. The 23rd is a Wednesday: Glorious. The 24th is Luminous. */
const at = (day: number, hour: number, minute = 0) => vi.setSystemTime(new Date(2026, 11, day, hour, minute));
const time = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(23, 23, 50);
});
afterEach(() => vi.useRealTimers());

describe('finding the unfinished Rosary', () => {
    it('offers the one left at 11:50 PM from 12:10 AM, for 36 hours', () => {
        save(STEP);
        expect(findUnfinishedRosary()).toBeNull();
        at(24, 0, 10);
        expect(findUnfinishedRosary()).toEqual({ mysteryType: 'glorious', currentStepIndex: STEP, leftAt: time(23, 23, 50), lastNight: true });
        at(24, 21);
        expect(findUnfinishedRosary()).toMatchObject({ lastNight: true });
        at(25, 11, 49);
        expect(findUnfinishedRosary()).toMatchObject({ currentStepIndex: STEP, lastNight: false });
        at(25, 11, 51);
        expect(findUnfinishedRosary()).toBeNull();
    });

    it('does not call the morning "last night"', () => {
        at(23, 9);
        save(STEP);
        at(24, 9);
        expect(findUnfinishedRosary()).toMatchObject({ lastNight: false });
    });

    it('offers nothing that was not begun, or was finished', () => {
        for (const step of [0, LAST_STEP]) {
            at(23, 23, 50);
            clearPrayerProgress();
            save(step);
            at(24, 8);
            expect(findUnfinishedRosary()).toBeNull();
        }
    });

    it('offers one saved by the older version, without calling it "last night"', () => {
        at(24, 10);
        localStorage.setItem('rosary_prayer_progress_glorious', JSON.stringify({ mysteryType: 'glorious', currentStepIndex: STEP, date: '2026-12-23', language: 'en' }));
        expect(findUnfinishedRosary()).toMatchObject({ currentStepIndex: STEP, lastNight: false });
    });

    it.each(['{}', 'null', '[]', '5', '{"currentStepIndex":7}', '{"broken'])('survives odd stored data: %s', (raw) => {
        for (const key of ['rosary_prayer_progress_glorious', 'rosary_prayer_progress_archive_v1']) {
            localStorage.setItem(key, raw);
            expect(findUnfinishedRosary()).toBeNull();
        }
    });

    it('still offers it after a new one of the same mystery was begun, until that one is as far', () => {
        save(STEP);
        at(24, 8);
        save(1);
        expect(findUnfinishedRosary()).toMatchObject({ currentStepIndex: STEP });
        save(STEP);
        expect(findUnfinishedRosary()).toBeNull();
    });

    it('names the part of the Rosary', () => {
        const part = (currentStepIndex: number) => partOfRosary({ mysteryType: 'glorious', currentStepIndex, leftAt: 0, lastNight: true });
        expect([1, 5, 6, 20, 21, STEP, 51, 80, 81, LAST_STEP - 1].map(part)).toEqual(['opening', 'opening', 1, 1, 2, 3, 4, 5, 'closing', 'closing']);
    });
});

describe('continuing it', () => {
    const leaveAndContinue = () => {
        save(STEP);
        at(24, 8);
        continueUnfinishedRosary(findUnfinishedRosary()!, 'en');
    };

    it('makes it valid for today at the same step', () => {
        leaveAndContinue();
        expect(hasValidPrayerProgress('glorious')).toBe(true);
        expect(loadPrayerProgress('glorious')).toMatchObject({ currentStepIndex: STEP, date: '2026-12-24' });
        expect(isCarriedOver('glorious')).toBe(true);
    });

    it('is offered again at the new step when it is left again', () => {
        leaveAndContinue();
        save(STEP + 1);
        save(STEP + 2);
        at(24, 20);
        expect(findUnfinishedRosary()).toEqual({ mysteryType: 'glorious', currentStepIndex: STEP + 2, leftAt: time(23, 23, 50), lastNight: true });
    });

    it('is never offered again once finished, also when another Rosary follows', () => {
        save(STEP);
        at(24, 7);
        save(1); // begins a new one, so last night's goes to the archive
        continueUnfinishedRosary(findUnfinishedRosary()!, 'en');
        save(LAST_STEP);
        putAwayOtherMysteries('glorious');
        expect(findUnfinishedRosary()).toBeNull();
        save(LAST_STEP, 'luminous');
        putAwayOtherMysteries('luminous');
        expect(loadPrayerProgress('glorious')).toBeNull();
        expect(findUnfinishedRosary()).toBeNull();
        at(25, 8);
        expect(findUnfinishedRosary()).toBeNull();
    });
});

describe('starting today\'s instead', () => {
    it('stops offering it and keeps it in the archive', () => {
        save(STEP);
        at(24, 8);
        declineUnfinishedRosary(findUnfinishedRosary()!);
        expect(findUnfinishedRosary()).toBeNull();
        expect(loadProgressArchive().glorious).toMatchObject({ currentStepIndex: STEP });
        save(3, 'luminous');
        expect(findUnfinishedRosary()).toBeNull();
    });

    it('one already continued today stays in progress on the Mysteries tab', () => {
        save(STEP);
        at(24, 8);
        continueUnfinishedRosary(findUnfinishedRosary()!, 'en');
        declineUnfinishedRosary(findUnfinishedRosary()!);
        expect(findUnfinishedRosary()).toBeNull();
        expect(hasValidPrayerProgress('glorious')).toBe(true);
    });

    it('makes room when it is the same mystery as today\'s', () => {
        save(STEP, 'luminous');
        at(24, 8);
        continueUnfinishedRosary(findUnfinishedRosary()!, 'en');
        declineUnfinishedRosary(findUnfinishedRosary()!);
        expect(loadPrayerProgress('luminous')).toBeNull();
        expect(loadProgressArchive().luminous).toMatchObject({ currentStepIndex: STEP });
        expect(findUnfinishedRosary()).toBeNull();
    });
});

describe('finishing another mystery', () => {
    it('keeps what is unfinished today, and archives last night\'s so it is still offered', () => {
        save(STEP);
        at(24, 8);
        save(12, 'joyful');
        save(LAST_STEP, 'sorrowful');
        save(LAST_STEP, 'luminous');
        putAwayOtherMysteries('luminous');
        expect(loadPrayerProgress('joyful')).toMatchObject({ currentStepIndex: 12 });
        expect(loadPrayerProgress('luminous')).toMatchObject({ currentStepIndex: LAST_STEP });
        expect(loadPrayerProgress('sorrowful')).toBeNull();
        expect(loadPrayerProgress('glorious')).toBeNull();
        expect(findUnfinishedRosary()).toMatchObject({ mysteryType: 'glorious', currentStepIndex: STEP });
    });
});
