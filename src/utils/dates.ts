/**
 * The one place that turns a moment into a calendar day, and counts days.
 *
 * A "day" in this app is the day on the person's own clock. `toISOString()`
 * gives the day in UTC, which in US Central is already tomorrow at 6 PM. That
 * is how evening prayers were lost (B-01). A lint rule keeps it from coming back.
 *
 * Days are written `YYYY-MM-DD`, so they can be compared and sorted as text.
 */

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

const MS_PER_DAY = 86_400_000;

/** The calendar day on the person's own clock. */
export function localISODate(date: Date = new Date()): string {
    return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The calendar day in UTC. Only for reading what versions before Phase 1.2 saved. */
export function utcISODate(date: Date = new Date()): string {
    return date.toISOString().slice(0, 10);
}

/** Midnight at the start of that day on the person's own clock. */
export function parseLocalDate(iso: string): Date {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day);
}

/** The day `n` days later, or earlier when `n` is negative. */
export function addDays(iso: string, n: number): string {
    const [year, month, day] = iso.split('-').map(Number);
    return localISODate(new Date(year, month - 1, day + n));
}

/**
 * How many days `b` is after `a`. Counted in UTC, where every day has 24 hours,
 * so the days when the clocks change cannot add or drop one.
 */
export function diffDays(a: string, b: string): number {
    const utc = (iso: string) => {
        const [year, month, day] = iso.split('-').map(Number);
        return Date.UTC(year, month - 1, day);
    };
    return Math.round((utc(b) - utc(a)) / MS_PER_DAY);
}

export function daysInYear(year: number): number {
    return diffDays(`${year}-01-01`, `${year + 1}-01-01`);
}
