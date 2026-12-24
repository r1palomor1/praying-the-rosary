import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localISODate } from '../utils/dates';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from '../utils/SacredPrayerFlowEngine';
import { pathTo, screenInAddress, screenToOpen } from './screens';

const saveProgress = (prayer: string, currentStepIndex: number, date = localISODate()) =>
    localStorage.setItem(`rosary_prayer_progress_${prayer}`, JSON.stringify({ mysteryType: prayer, currentStepIndex, date, language: 'en' }));

describe('addresses', () => {
    it('only known screens have one', () => {
        expect(screenInAddress('#/progress')).toBe('progress');
        expect(screenInAddress('#progress')).toBe('progress');
        for (const hash of ['', '#', '#/', '#/Progress', '#/progress/2', '#/toString', '#/__proto__']) expect(screenInAddress(hash), hash).toBeNull();
    });

    it('Back always goes through the first screen', () => {
        expect(pathTo('prayer-selection')).toEqual(['prayer-selection']);
        expect(pathTo('prayer')).toEqual(['prayer-selection', 'home', 'prayer']);
        expect(pathTo('bible-in-year')).toEqual(['prayer-selection', 'bible-in-year']);
    });
});

describe('what an address may open', () => {
    const rosarySteps = new PrayerFlowEngine('joyful', 'en').getTotalSteps();
    const sacredSteps = new SacredPrayerFlowEngine('en').getTotalSteps();

    it.each([
        ['prayer', 'joyful', 'joyful', rosarySteps, 'home'],
        ['sacred-prayers', 'joyful', 'sacred_prayers', sacredSteps, 'prayer-selection'],
    ] as const)('%s: only while it is unfinished today', (screen, mystery, prayer, steps, otherwise) => {
        expect(screenToOpen(screen, mystery), 'not begun').toBe(otherwise);
        for (const [step, date, opens] of [
            [0, localISODate(), false], [1, localISODate(), true], [steps - 2, localISODate(), true],
            [steps - 1, localISODate(), false], [steps + 5, localISODate(), false], [5, '2020-01-01', false],
        ] as const) {
            saveProgress(prayer, step, date);
            expect(screenToOpen(screen, mystery), `step ${step} of ${steps} on ${date}`).toBe(opens ? screen : otherwise);
        }
        localStorage.setItem(`rosary_prayer_progress_${prayer}`, '{broken');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(screenToOpen(screen, mystery)).toBe(otherwise);
    });

    it('the finished screens and the language choice never open', () => {
        expect(screenToOpen('complete', 'joyful')).toBe('home');
        expect(screenToOpen('sacred-complete', 'joyful')).toBe('prayer-selection');
        expect(screenToOpen('language', 'joyful')).toBe('prayer-selection');
        expect(screenToOpen('progress', 'joyful')).toBe('progress');
    });
});

beforeEach(() => vi.restoreAllMocks());
