import { useDataVersion } from '../data-safety/dataEvents';
import { getReadingDays } from '../utils/dailyReadingsHistory';
import { readRecord } from '../utils/prayerRecord';
import { useBibleProgress } from './useBibleProgress';
import { useToday } from './useToday';

/** `day`: of the Bible in a Year. */
export type OpenToday = { what: 'bible'; day: number } | { what: 'readings' } | { what: 'sacred' };

/** What could come after the Rosary: the first of these that is still open today, or nothing. The Bible only when it was begun. */
export function useOpenToday(): OpenToday | null {
    const { bibleStartDate, isYearComplete, missedDays, planDay, isDayComplete } = useBibleProgress();
    const today = useToday();
    useDataVersion(['readings', 'sacred']);

    const isBibleOpen = bibleStartDate !== null && !isYearComplete && (missedDays.length > 0 || !isDayComplete(planDay));
    if (isBibleOpen) return { what: 'bible', day: planDay };
    if (!getReadingDays().has(today)) return { what: 'readings' };
    if (!readRecord('sacred').days.has(today)) return { what: 'sacred' };
    return null;
}
