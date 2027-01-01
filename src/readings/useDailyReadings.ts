import { useCallback, useEffect, useState } from 'react';
import type { DayOfReadings } from '../services/massReadings';
import type { Language } from '../types';
import { loadDay, loadReflection } from './loadDay';
import type { Reflection } from './parts';

interface Texts {
    day: DayOfReadings | null;
    savedAt: number | null;
    reflection: Reflection | null;
    isReflectionMissing: boolean;
    /** The readings are there, or nobody has them. */
    isAnswered: boolean;
}

const NOTHING: Texts = { day: null, savedAt: null, reflection: null, isReflectionMissing: false, isAnswered: false };

/** The texts of a day (YYYY-MM-DD). The readings and the words of the Popes come at the same time, and each is there as soon as it arrives. */
export function useDailyReadings(date: string, language: Language) {
    const asked = `${date}|${language}`;
    const [attempt, setAttempt] = useState(0);
    const [loaded, setLoaded] = useState<Texts & { asked: string }>({ ...NOTHING, asked });
    /** What was asked for once more, and has not answered yet. */
    const [reloading, setReloading] = useState({ readings: '', reflection: '' });
    const texts = loaded.asked === asked ? loaded : NOTHING;

    useEffect(() => {
        const leave = new AbortController();
        const show = (texts: Partial<Texts>) => {
            if (!leave.signal.aborted) setLoaded((now) => ({ ...(now.asked === asked ? now : NOTHING), ...texts, asked }));
        };
        // They fail only when nobody wants them any more
        loadDay(date, language, { signal: leave.signal, onCopy: (day) => show({ day }) }).then(({ day, savedAt }) => {
            show({ day, savedAt, isAnswered: true });
            setReloading((now) => ({ ...now, readings: '' }));
        }, () => {});
        loadReflection(date, language, leave.signal).then(({ reflection, isMissing }) => {
            show({ reflection, isReflectionMissing: isMissing });
            setReloading((now) => ({ ...now, reflection: '' }));
        }, () => {});
        // Another day, or the screen was left: a late answer is not wanted any more
        return () => leave.abort();
    }, [asked, date, language, attempt]);

    const reload = useCallback(() => {
        setReloading({ readings: asked, reflection: asked });
        setAttempt((now) => now + 1);
    }, [asked]);

    const { day, savedAt, reflection, isReflectionMissing, isAnswered } = texts;
    return { day, savedAt, reflection, isReflectionMissing, isLoading: !day && !isAnswered, isReloading: reloading.readings === asked, isReflectionReloading: reloading.reflection === asked, reload };
}
