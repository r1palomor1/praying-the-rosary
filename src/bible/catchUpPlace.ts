/** Reads what `bible_catch_up` says. On its own, because the data of a journey, Home and the Bible all need it. */

/**
 * From which day the plan counts after "Go on with today", or null when all days do. `saved` is the stored text or its
 * value. It was chosen for one start date, so with another one it means nothing.
 */
export function catchUpFrom(saved: unknown, startDate: string | null | undefined): number | null {
    let value = saved;
    if (typeof saved === 'string') {
        try {
            value = JSON.parse(saved);
        } catch {
            return null;
        }
    }
    if (!value || typeof value !== 'object') return null;
    const { start_date, from_day } = value as { start_date?: unknown; from_day?: unknown };
    if (!startDate || start_date !== startDate || typeof from_day !== 'number') return null;
    return Number.isInteger(from_day) && from_day >= 1 && from_day <= 365 ? from_day : null;
}
