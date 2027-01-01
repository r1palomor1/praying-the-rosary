import { useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';
import { useDataVersion } from '../data-safety/dataEvents';
import { READINGS_CHANGED_EVENT, getReadingDays } from '../utils/dailyReadingsHistory';
import { marksOf, type ReadMarks } from './readingMarks';
import { getReadingsPlayer, subscribeToReadings, type ReadingsPlayerState } from './readingsPlayer';

/** What was read on a day (YYYY-MM-DD), and on which days everything was. Up to date also when it was marked on another screen. */
export function useReadingMarks(date: string): { marks: ReadMarks; days: ReadonlySet<string> } {
    const storedVersion = useDataVersion(['readings']);
    const [change, refresh] = useReducer((count: number) => count + 1, 0);
    useEffect(() => {
        window.addEventListener(READINGS_CHANGED_EVENT, refresh);
        return () => window.removeEventListener(READINGS_CHANGED_EVENT, refresh);
    }, []);
    const version = `${storedVersion}|${change}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the version says when the stored data was changed
    return useMemo(() => ({ marks: marksOf(date), days: getReadingDays() }), [date, version]);
}

/** What the voice of Daily Readings does now, on every screen. */
export const useReadingsPlayer = (): ReadingsPlayerState => useSyncExternalStore(subscribeToReadings, getReadingsPlayer);
