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
    /** The day is out of our Bible, because the server is slow. */
    isLate: boolean;
    /** The official text, while somebody still reads the one out of our Bible. */
    next: DayOfReadings | null;
}

const NOTHING: Texts = { day: null, savedAt: null, reflection: null, isReflectionMissing: false, isAnswered: false, isLate: false, next: null };

/**
 * The texts of a day (YYYY-MM-DD). The readings and the words of the Popes come at the same time, and each is there as soon
 * as it arrives. While it `isInUse`, an official text that comes late waits, so that the words do not change under the reader.
 */
export function useDailyReadings(date: string, language: Language, isInUse = false) {
    const asked = `${date}|${language}`;
    const [attempt, setAttempt] = useState(0);
    const [loaded, setLoaded] = useState<Texts & { asked: string }>({ ...NOTHING, asked });
    /** What was asked for once more, and has not answered yet. */
    const [reloading, setReloading] = useState({ readings: '', reflection: '' });
    if (loaded.next && !isInUse) setLoaded({ ...loaded, day: loaded.next, next: null, isLate: false });
    const texts = loaded.asked === asked ? loaded : NOTHING;

    useEffect(() => {
        const leave = new AbortController();
        const show = (change: Partial<Texts> | ((now: Texts) => Partial<Texts>)) => {
            if (leave.signal.aborted) return;
            setLoaded((stored) => {
                const now = stored.asked === asked ? stored : NOTHING;
                return { ...now, ...(typeof change === 'function' ? change(now) : change), asked };
            });
        };
        // They fail only when nobody wants them any more
        loadDay(date, language, {
            signal: leave.signal,
            onCopy: (day) => show({ day }),
            // Only in the place of nothing
            onLate: (day) => show((now) => (now.day ? {} : { day, isLate: true })),
        }).then(({ day, savedAt }) => {
            show((now) => (now.isLate && day && day.fromOurBible !== 'all' ? { next: day, isAnswered: true } : { day: day ?? now.day, savedAt, isAnswered: true, isLate: false }));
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

    const { day, savedAt, reflection, isReflectionMissing, isAnswered, isLate } = texts;
    return { day, savedAt, reflection, isReflectionMissing, isLate, isLoading: !day && !isAnswered, isReloading: reloading.readings === asked, isReflectionReloading: reloading.reflection === asked, reload };
}
