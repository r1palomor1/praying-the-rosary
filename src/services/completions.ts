/** The one place that records a finished prayer. A screen that shows the result only shows it. */
import { notifyDataChanged } from '../data-safety/dataEvents';
import { writeText } from '../data-safety/safeStorage';
import type { MysterySetType } from '../types';
import { localISODate } from '../utils/dates';
import { deviceLanguage, savedLanguage } from '../utils/firstLanguage';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { savePrayerCompletion } from '../utils/prayerHistory';
import { saveSacredCompletion } from '../utils/sacredHistory';
import { savePrayerProgress } from '../utils/storage';

/** Moves a "last completed" day forward, never back. */
function markLastCompleted(key: 'rosary_last_completed' | 'sacred_last_completed', day: string): void {
    if ((localStorage.getItem(key) ?? '') < day) writeText(key, day);
}

/**
 * Call it the moment the last prayer ends: before the closing blessing and before
 * any screen changes, so that nothing that happens afterwards can lose it.
 * Finishing the same mysteries twice in a day counts once.
 */
export function recordRosaryCompletion(mysteryType: MysterySetType, finishedAt = new Date()): void {
    const day = localISODate(finishedAt);
    // The history first: it matters most, should the storage be full.
    savePrayerCompletion(mysteryType, day);
    markLastCompleted('rosary_last_completed', day);
    if (day === localISODate()) {
        const language = savedLanguage() ?? deviceLanguage();
        const lastStep = new PrayerFlowEngine(mysteryType, language).getTotalSteps() - 1;
        savePrayerProgress({ mysteryType, currentStepIndex: lastStep, language });
    }
    notifyDataChanged(['rosary']);
}

/** The same for Sacred Prayers. Their progress is left as it is. */
export function recordSacredCompletion(finishedAt = new Date()): void {
    const day = localISODate(finishedAt);
    saveSacredCompletion(day);
    markLastCompleted('sacred_last_completed', day);
    notifyDataChanged(['sacred']);
}
