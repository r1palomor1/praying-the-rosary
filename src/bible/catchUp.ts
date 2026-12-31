/**
 * "Catch up" in Bible in a Year: three ways to go on after missed days. None of them takes away a day that was read.
 * Each returns how to undo it, or null, with nothing changed, when there is not enough room or nothing to do.
 */
import { CATCH_UP_KEY } from '../data-safety/keyRegistry';
import { readJson } from '../data-safety/safeStorage';
import { readEverything, storeAll } from '../data-safety/storeAll';
import { announceChanges } from '../services/dataRefresh';
import { PLAN_DAYS, getPlanDay, isYearRead, openDaysOf } from '../utils/biblePlanDay';
import { addDays, diffDays, localISODate } from '../utils/dates';

export { catchUpFrom } from './catchUpPlace';

const START_KEY = 'bible_start_date';
const DAYS_KEY = 'bible_completed_days';

function store(changes: Record<string, string | null>): (() => void) | null {
    const stored = readEverything();
    const before = Object.fromEntries(Object.keys(changes).map((key) => [key, stored[key] ?? null]));
    const write = (values: Record<string, string | null>) => {
        try {
            storeAll(values);
        } catch (error) {
            console.error('The plan could not be changed:', error);
            return false;
        }
        announceChanges(Object.keys(values));
        return true;
    };
    return write(changes) ? () => void write(before) : null;
}

/** The days before today wait in the calendar. */
export function goOnWithToday(): (() => void) | null {
    const start = localStorage.getItem(START_KEY);
    const day = start ? diffDays(start, localISODate()) + 1 : 0;
    if (day < 1 || day > PLAN_DAYS) return null;
    return store({ [CATCH_UP_KEY]: JSON.stringify({ start_date: start, from_day: day }) });
}

export const readMissedFirst = (): (() => void) | null => store({ [CATCH_UP_KEY]: null });

export interface Move {
    /** The first day that was not read. It is read today. */
    day: number;
    /** The new dates of day 1 and day 365. */
    start: string;
    end: string;
    /** So many days later than now. */
    later: number;
}

/** What "Move my plan" would do, or null when nothing is open before today. */
export function moveOf({ startDate, completedDays, today }: { startDate: string | null; completedDays: readonly number[]; today: string }): Move | null {
    if (!startDate || isYearRead(completedDays) || openDaysOf({ startDate, completedDays, today }).length === 0) return null;
    const day = getPlanDay({ startDate, completedDays, today });
    const start = addDays(today, 1 - day);
    return { day, start, end: addDays(start, PLAN_DAYS - 1), later: diffDays(startDate, start) };
}

export function movePlan(): (() => void) | null {
    const move = moveOf({ startDate: localStorage.getItem(START_KEY), completedDays: readJson<number[]>(DAYS_KEY, []), today: localISODate() });
    return move && store({ [START_KEY]: move.start, [CATCH_UP_KEY]: null });
}
