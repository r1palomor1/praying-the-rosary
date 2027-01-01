import { useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PATIENCE_MS, loadDay, loadReflection, type LoadedReadings, type LoadedReflection } from '../readings/loadDay';
import { isAllThere, partsOf, type Part } from '../readings/parts';
import { isDayBegun, progressOf } from '../readings/readingMarks';
import { getReadingsPlayer, killDailyReadingsPlayback, noteLoadedDay, playReadings, resumeReadings } from '../readings/readingsPlayer';
import { useReadingMarks, useReadingsPlayer } from '../readings/useReadingMarks';
import { churchDay } from '../services/churchCalendar';
import type { Language } from '../types';
import { VESTMENT_HEX } from '../utils/vestmentColours';
import { useChurchDay } from './useChurchDay';
import { useTextOnDemand } from './useTextOnDemand';

interface TextOfDay {
    title: string;
    parts: Part[];
    /** Nothing is missing, and it is the official text. */
    isWhole: boolean;
}

const NO_PARTS: Part[] = [];

/** When the server is slow, the readings are out of our Bible, and the words of the Popes follow at the end. Fails when there are no readings. */
async function loadTextOfDay(date: string, language: Language): Promise<TextOfDay> {
    const popes = loadReflection(date, language);
    const [{ day, savedAt }, answer] = await Promise.all([
        new Promise<LoadedReadings>((resolve, reject) => {
            loadDay(date, language, { onLate: (day) => resolve({ day, savedAt: null }) }).then(resolve, reject);
        }),
        Promise.race([popes, new Promise<null>((resolve) => { setTimeout(() => resolve(null), PATIENCE_MS); })]),
    ]);
    if (!day) throw new Error('There are no readings for this day');
    const title = (await churchDay(date, language)).title || (day.title ?? '');
    if (!answer) void popes.then(({ reflection }) => noteLoadedDay({ date, language, title, parts: partsOf(day, reflection, language) }));
    const { reflection, isMissing }: LoadedReflection = answer ?? { reflection: null, isMissing: true };
    const parts = partsOf(day, reflection, language);
    return { title, parts, isWhole: !isMissing && savedAt === null && !day.fromOurBible && isAllThere(parts) };
}

/** The quick play of Daily Readings on Home. The voice itself is in src/readings/readingsPlayer.ts. `date` is YYYY-MM-DD. */
export function useDailyReadingsPlayback(date: string) {
    const { language } = useApp();
    const { marks } = useReadingMarks(date);
    const { status, line } = useReadingsPlayer();
    const liturgicalColor = VESTMENT_HEX[useChurchDay(date, language).colour];

    // The text itself. Home shows how far a day is once it was begun, and that takes the text; otherwise it waits for a tap.
    const { text, isLoading, getText, stopLoading } = useTextOnDemand(
        `readings|${date}|${language}`,
        () => loadTextOfDay(date, language),
        ({ isWhole }) => isWhole,
        !marks.isWholeDay && isDayBegun(date),
    );
    const parts = text?.parts ?? NO_PARTS;

    /** Loads the text first if it is not there yet. */
    const play = useCallback(async (): Promise<'started' | 'stopped' | 'failed'> => {
        const now = getReadingsPlayer();
        if (now.status === 'playing') return 'started';
        if (now.status === 'paused' && now.id === 'all' && now.date === date) {
            resumeReadings();
            return 'started';
        }
        const result = text ? { status: 'loaded' as const, text } : await getText();
        if (result.status !== 'loaded') return result.status;
        return playReadings({ date, language, ...result.text }) ? 'started' : 'failed';
    }, [text, getText, date, language]);

    const progressPercentage = progressOf(date, parts, language, marks);
    return {
        isPlaying: status === 'playing',
        currentSubtitle: status === 'playing' ? line : null,
        play,
        stop: killDailyReadingsPlayback,
        isLoading,
        stopLoading,
        liturgicalColor,
        isComplete: progressPercentage === 100,
        progressPercentage,
    };
}
