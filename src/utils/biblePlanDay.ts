/** Which day of Bible in a Year is to be read. The one place that decides it, for every screen. */
import { addDays, diffDays } from './dates';

export const PLAN_DAYS = 365;

interface PlanPlace {
    /** `YYYY-MM-DD`, or null when it was never begun. */
    startDate: string | null;
    completedDays: readonly number[];
    /** `YYYY-MM-DD` */
    today: string;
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

/** Always a day of the plan, 1 to 365: the first one that was missed, otherwise the day of today, and after the whole year the last one. */
export function getPlanDay({ startDate, completedDays, today }: PlanPlace): number {
    if (isYearRead(completedDays)) return PLAN_DAYS;
    const todays = dayOfToday(startDate, today);
    const completed = new Set(completedDays);
    for (let day = 1; day < todays; day++) if (!completed.has(day)) return day;
    return todays;
}
