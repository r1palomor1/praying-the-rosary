/** The app's screens, their addresses, and which of them an address may open. */
import type { MysterySetType } from '../types';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from '../utils/SacredPrayerFlowEngine';
import { hasValidPrayerProgress, loadPrayerProgress } from '../utils/storage';

const SCREENS = [
    'language', 'prayer-selection', 'home', 'mysteries', 'prayers', 'prayer', 'complete', 'progress',
    'sacred-prayers', 'sacred-complete', 'daily-readings', 'bible-in-year', 'inspiration-ai',
] as const;

export type AppScreen = (typeof SCREENS)[number];

/** The first screen, from which every other one is opened. Only here does Back leave the app. */
export const FIRST_SCREEN: AppScreen = 'prayer-selection';

const ROSARY_TABS: readonly AppScreen[] = ['mysteries', 'prayers', 'progress', 'prayer'];

export const addressOf = (screen: AppScreen) => `#/${screen}`;

/** The screen an address names, or `null` when it names none. */
export function screenInAddress(hash: string): AppScreen | null {
    const name = hash.replace(/^#\/?/, '');
    return SCREENS.find((screen) => screen === name) ?? null;
}

/** The screens Back goes through when `screen` was opened by its address. */
export function pathTo(screen: AppScreen): AppScreen[] {
    if (screen === FIRST_SCREEN) return [FIRST_SCREEN];
    return ROSARY_TABS.includes(screen) ? [FIRST_SCREEN, 'home', screen] : [FIRST_SCREEN, screen];
}

/** Begun today and not finished yet. */
function isBeingPrayed(prayer: MysterySetType | 'sacred_prayers'): boolean {
    const step = loadPrayerProgress(prayer)?.currentStepIndex ?? 0;
    if (step <= 0 || !hasValidPrayerProgress(prayer)) return false;
    const engine = prayer === 'sacred_prayers' ? new SacredPrayerFlowEngine('en') : new PrayerFlowEngine(prayer, 'en');
    return step < engine.getTotalSteps() - 1;
}

/**
 * The screen to show when someone arrives by an address, a reload, or Back and Forward.
 *
 * The completion screens record a finished prayer as soon as they are shown, and
 * a prayer screen finishes by itself when the saved step is the last one. So the
 * first are never opened this way, and the second only with a prayer that is
 * really unfinished.
 */
export function screenToOpen(asked: AppScreen, mystery: MysterySetType): AppScreen {
    switch (asked) {
        case 'prayer':
            return isBeingPrayed(mystery) ? 'prayer' : 'home';
        case 'complete':
            return 'home';
        case 'sacred-prayers':
            return isBeingPrayed('sacred_prayers') ? 'sacred-prayers' : FIRST_SCREEN;
        case 'sacred-complete':
        case 'language':
            return FIRST_SCREEN;
        default:
            return asked;
    }
}
