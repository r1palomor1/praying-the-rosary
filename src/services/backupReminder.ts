/** Decides when to remind someone to make a backup: quietly, and only when there is much to lose. */
import { countData } from '../data-safety/counts';
import { notifyDataChanged, useDataVersion } from '../data-safety/dataEvents';
import { LAST_EXPORT_KEY, REMINDER_SNOOZE_KEY } from '../data-safety/keyRegistry';
import { writeText } from '../data-safety/safeStorage';
import { addDays, diffDays, localISODate } from '../utils/dates';

const MANY_ROSARIES = 30;
const REMIND_AFTER_DAYS = 45;
const SNOOZE_DAYS = 30;

/** Whole days from now until `day`; negative when it has passed. `null` when there is no such day. */
function daysUntil(day: string | null): number | null {
    const date = day ? new Date(day.length === 10 ? `${day}T00:00:00` : day) : null;
    return date && !Number.isNaN(date.getTime()) ? diffDays(localISODate(), localISODate(date)) : null;
}

export function isBackupDue(): boolean {
    // A day far ahead can only come from a clock that was wrong, so it does not count.
    const snoozed = daysUntil(localStorage.getItem(REMINDER_SNOOZE_KEY));
    if (snoozed !== null && snoozed > 0 && snoozed <= SNOOZE_DAYS) return false;
    const exported = daysUntil(localStorage.getItem(LAST_EXPORT_KEY));
    if (exported !== null && exported > -REMIND_AFTER_DAYS && exported <= 1) return false;
    return countData({ rosary_prayer_history: localStorage.getItem('rosary_prayer_history') ?? '[]' }).rosary >= MANY_ROSARIES;
}

export function useBackupReminder(): boolean {
    useDataVersion(['rosary', 'safety']);
    return isBackupDue();
}

/** "Not now". */
export function snoozeBackupReminder(): void {
    writeText(REMINDER_SNOOZE_KEY, addDays(localISODate(), SNOOZE_DAYS));
    notifyDataChanged(['safety']);
}
