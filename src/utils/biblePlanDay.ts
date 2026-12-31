/** Which day of Bible in a Year is to be read. The one place that decides it, for every screen. */
import { addDays, diffDays } from './dates';

export const PLAN_DAYS = 365;

interface PlanPlace {
    /** `YYYY-MM-DD`, or null when it was never begun. */
    startDate: string | null;
    completedDays: readonly number[];
    /** `YYYY-MM-DD` */
    today: string;
    /** "Go on with today" in Catch up: the days before this one wait, and are not asked for. See src/bible/catchUp.ts */
    fromDay?: number | null;
}

const isDate = (startDate: string | null): startDate is string => !!startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate);

/** The date to which a day of the plan belongs, as in the calendar of the Bible screen. Without a start it is today. */
export const dateOfPlanDay = (startDate: string | null, day: number, today: string): string => (isDate(startDate) ? addDays(startDate, day - 1) : today);

/** The day that the calendar asks for, counted from the start. After the last day of the plan it stays there. */
function dayOfToday(startDate: string | null, today: string): number {
    if (!isDate(startDate)) return 1;
    return Math.min(Math.max(diffDays(startDate, today) + 1, 1), PLAN_DAYS);
}

/** Every day of the plan was read. A day that is listed twice counts once. */
export function isYearRead(completedDays: readonly number[]): boolean {
    const completed = new Set(completedDays);
    return Array.from({ length: PLAN_DAYS }, (_, index) => index + 1).every((day) => completed.has(day));
}

/** Every day before today that was not read. */
export function openDaysOf({ startDate, completedDays, today }: PlanPlace): number[] {
    if (!isDate(startDate)) return [];
    const completed = new Set(completedDays);
    const before = Math.min(Math.max(diffDays(startDate, today), 0), PLAN_DAYS);
    return Array.from({ length: before }, (_, index) => index + 1).filter((day) => !completed.has(day));
}

/** The same without the days that wait since "Go on with today". */
export const missedDaysOf = (place: PlanPlace): number[] => openDaysOf(place).filter((day) => day >= (place.fromDay ?? 1));

/**
 * Always a day of the plan, 1 to 365: the first one that was missed, otherwise the day of today, and after the whole year
 * the last one. When the year is over, the days that waited are asked for too.
 */
export function getPlanDay(place: PlanPlace): number {
    const { startDate, completedDays, today } = place;
    if (isYearRead(completedDays)) return PLAN_DAYS;
    const todays = dayOfToday(startDate, today);
    const next = missedDaysOf(place).find((day) => day < todays);
    if (next) return next;
    return todays === PLAN_DAYS && completedDays.includes(PLAN_DAYS) ? openDaysOf(place)[0] ?? PLAN_DAYS : todays;
}
