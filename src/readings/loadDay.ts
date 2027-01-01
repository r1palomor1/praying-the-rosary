/** Where the texts of a day come from, best first. Nobody has to ask for more than one of these. */
import { apiGet } from '../services/apiClient';
import { askForReadings, loadFromOurBible, type DayOfReadings } from '../services/massReadings';
import type { Language } from '../types';
import { hasWords } from '../utils/bibleReadings';
import type { Reflection } from './parts';
import { getSaved, saveCopy } from './savedDays';

const TIME_LIMIT_MS = 20_000;
/** The server answers within 2 seconds as a rule. After this, someone who waits gets the passages out of our Bible meanwhile. */
export const PATIENCE_MS = 4_000;

const isWhole = ({ readings }: DayOfReadings) => readings.every(({ text }) => hasWords(text));

export interface LoadedReadings {
    /** Null when there are no readings at all. */
    day: DayOfReadings | null;
    /** When the copy was saved, if the official text could not be loaded and this is a copy of it. */
    savedAt: number | null;
}

interface Options {
    signal?: AbortSignal;
    /** There is a copy, and the server has not answered yet. */
    onCopy?: (day: DayOfReadings) => void;
    /** There is no copy, and the server is slow. This is out of our Bible, until the official text comes. */
    onLate?: (day: DayOfReadings) => void;
}

/** The official text, or its copy on the device, or the same passages out of the Bible of the app. Fails only when it was ended with `signal`. */
export async function loadDay(date: string, language: Language, { signal, onCopy, onLate }: Options = {}): Promise<LoadedReadings> {
    const saved = getSaved<DayOfReadings>('readings', date, language);
    let hasAnswer = false;
    void saved.then((copy) => { if (copy && !hasAnswer && !signal?.aborted) onCopy?.(copy.value); });
    let ours: DayOfReadings | null = null;
    const timer = onLate && setTimeout(async () => {
        if (signal?.aborted || await saved) return;
        const day = await loadFromOurBible(date, language);
        if (!day || hasAnswer || signal?.aborted) return;
        ours = day;
        onLate(day);
    }, PATIENCE_MS);
    try {
        const day = await askForReadings(date, language, signal);
        hasAnswer = true;
        void saveCopy('readings', date, language, day);
        return { day, savedAt: null };
    } catch (error) {
        hasAnswer = true;
        if (signal?.aborted) throw error;
        console.warn('[Readings]', error);
        const copy = await saved;
        if (copy) return { day: copy.value, savedAt: copy.savedAt };
        // The same words stay, unless some of them are missing
        return { day: ours && isWhole(ours) ? ours : await loadFromOurBible(date, language), savedAt: null };
    } finally {
        clearTimeout(timer);
    }
}

export interface LoadedReflection {
    /** Null also when the Vatican has none for this day. */
    reflection: Reflection | null;
    isMissing: boolean;
}

/** The words of the Popes. Fails only when it was ended with `signal`. */
export async function loadReflection(date: string, language: Language, signal?: AbortSignal): Promise<LoadedReflection> {
    try {
        const { reflection } = await apiGet<{ reflection: Reflection | null }>('vatican-reflection', { date, lang: language }, { limitMs: TIME_LIMIT_MS, signal });
        if (!reflection || !hasWords(reflection.content)) return { reflection: null, isMissing: false };
        void saveCopy('reflection', date, language, reflection);
        return { reflection, isMissing: false };
    } catch (error) {
        if (signal?.aborted) throw error;
        console.warn('[Readings]', error);
        const copy = await getSaved<Reflection>('reflection', date, language);
        return { reflection: copy?.value ?? null, isMissing: !copy };
    }
}
