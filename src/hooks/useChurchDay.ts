import { useEffect, useState } from 'react';
import { knownChurchDay, openCalendar, type ChurchDay } from '../services/churchCalendar';
import type { Language } from '../types';

/** Loads a year of the calendar, and draws the page again when it is there. */
export function useCalendarYear(year: number, language: Language): void {
    const [, setLoaded] = useState('');
    useEffect(() => {
        let isCurrent = true;
        void openCalendar(year, language).then(() => { if (isCurrent) setLoaded(`${year}.${language}`); });
        return () => { isCurrent = false; };
    }, [year, language]);
}

/** The day of the Church on a local date (YYYY-MM-DD). The season and its colour are there at once, the name a moment later. */
export function useChurchDay(date: string, language: Language): ChurchDay {
    useCalendarYear(Number(date.slice(0, 4)), language);
    return knownChurchDay(date, language);
}
