import { useEffect, useMemo, useState } from 'react';
import type { Language } from '../types';
import { offlineLiturgicalDay, requestLiturgicalDay, type LiturgicalDay } from '../utils/liturgicalCalendar';

/** The liturgical day of a local date (YYYY-MM-DD). There at once; the server's answer replaces it when it comes. */
export function useLiturgicalDay(date: string, language: Language): LiturgicalDay {
    const asked = `${date}|${language}`;
    const [answer, setAnswer] = useState<{ asked: string; day: LiturgicalDay } | null>(null);

    useEffect(() => {
        let isCurrent = true;
        requestLiturgicalDay(date, language).then(
            (day) => { if (isCurrent) setAnswer({ asked, day }); },
            (error) => console.warn('The liturgical day could not be loaded:', error),
        );
        return () => { isCurrent = false; };
    }, [asked, date, language]);

    const offline = useMemo(() => offlineLiturgicalDay(date, language), [date, language]);
    return answer?.asked === asked ? answer.day : offline;
}
