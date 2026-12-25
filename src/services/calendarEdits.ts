/** Rosaries added or removed by hand in the calendar of the Progress screen. */
import { notifyDataChanged } from '../data-safety/dataEvents';
import { writeJson, writeText } from '../data-safety/safeStorage';
import type { MysterySetType } from '../types';
import { localISODate } from '../utils/dates';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { getPrayerHistory, type PrayerCompletion } from '../utils/prayerHistory';
import { hasValidPrayerProgress } from '../utils/storage';

const HISTORY = 'rosary_prayer_history';
const LAST_COMPLETED = 'rosary_last_completed';
const MYSTERIES: readonly MysterySetType[] = ['joyful', 'luminous', 'sorrowful', 'glorious'];

const isSame = (day: string, mysteryType: MysterySetType) => (entry: PrayerCompletion) =>
    entry?.date === day && entry.mysteryType === mysteryType;

/** The history is stored oldest first. */
function insert(history: PrayerCompletion[], added: PrayerCompletion): PrayerCompletion[] {
    const later = history.findIndex((entry) => entry?.date > added.date);
    return later < 0 ? [...history, added] : [...history.slice(0, later), added, ...history.slice(later)];
}

/** The mysteries prayed on a day, each once. */
export function rosariesOn(day: string): MysterySetType[] {
    const history = getPrayerHistory();
    return MYSTERIES.filter((mysteryType) => history.some(isSame(day, mysteryType)));
}

/** Returns false if it was not saved, or is there already. */
export function addRosary(day: string, mysteryType: MysterySetType): boolean {
    const history = getPrayerHistory();
    if (day > localISODate() || history.some(isSame(day, mysteryType))) return false;
    if (!writeJson(HISTORY, insert(history, { date: day, mysteryType, source: 'manual' }))) return false;
    if ((localStorage.getItem(LAST_COMPLETED) ?? '') < day) writeText(LAST_COMPLETED, day);
    notifyDataChanged(['rosary']);
    return true;
}

/**
 * Removes a Rosary from a day. The returned function brings it back; `null` means
 * that nothing was removed.
 *
 * Today's finished Rosary also goes back to its beginning. Otherwise it would
 * still show as finished, and opening it would record it again.
 */
export function removeRosary(day: string, mysteryType: MysterySetType): (() => void) | null {
    const history = getPrayerHistory();
    const removed = history.filter(isSame(day, mysteryType));
    const kept = history.filter((entry) => !removed.includes(entry));
    if (removed.length === 0 || !writeJson(HISTORY, kept)) return null;

    const lastCompleted = localStorage.getItem(LAST_COMPLETED);
    if (lastCompleted === day && !kept.some((entry) => entry?.date === day)) {
        const latest = kept.reduce((newest, entry) => (entry?.date > newest ? entry.date : newest), '');
        if (latest) writeText(LAST_COMPLETED, latest);
        else localStorage.removeItem(LAST_COMPLETED);
    }

    const progressKey = `rosary_prayer_progress_${mysteryType}`;
    const progress = day === localISODate() && isFinishedToday(mysteryType) ? localStorage.getItem(progressKey) : null;
    if (progress !== null) localStorage.removeItem(progressKey);
    notifyDataChanged(['rosary']);

    return () => {
        const now = getPrayerHistory();
        // Prayed again in the meantime: that entry stays.
        if (!now.some(isSame(day, mysteryType))) writeJson(HISTORY, removed.reduce(insert, now));
        if (lastCompleted !== null && (localStorage.getItem(LAST_COMPLETED) ?? '') < lastCompleted) writeText(LAST_COMPLETED, lastCompleted);
        if (progress !== null && localStorage.getItem(progressKey) === null) writeText(progressKey, progress);
        notifyDataChanged(['rosary']);
    };
}

function isFinishedToday(mysteryType: MysterySetType): boolean {
    if (!hasValidPrayerProgress(mysteryType)) return false;
    const { currentStepIndex } = JSON.parse(localStorage.getItem(`rosary_prayer_progress_${mysteryType}`) ?? '{}');
    return currentStepIndex >= new PrayerFlowEngine(mysteryType, 'en').getTotalSteps() - 1;
}
