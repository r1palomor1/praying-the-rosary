import { useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { loadDay, loadReflection } from '../readings/loadDay';
import { isAllThere, partsOf, type Part } from '../readings/parts';
import { isDayBegun, progressOf } from '../readings/readingMarks';
import { getReadingsPlayer, killDailyReadingsPlayback, playReadings, resumeReadings } from '../readings/readingsPlayer';
import { useReadingMarks, useReadingsPlayer } from '../readings/useReadingMarks';
import type { Language } from '../types';
import { getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { useLiturgicalDay } from './useLiturgicalDay';
import { useTextOnDemand } from './useTextOnDemand';

interface TextOfDay {
    title: string;
    parts: Part[];
    /** Nothing is missing, and it is the official text. */
    isWhole: boolean;
}

const NO_PARTS: Part[] = [];

/** Fails when there are no readings. */
async function loadTextOfDay(date: string, language: Language): Promise<TextOfDay> {
    const [{ day, savedAt }, { reflection, isMissing }] = await Promise.all([loadDay(date, language), loadReflection(date, language)]);
    if (!day) throw new Error('There are no readings for this day');
    const parts = partsOf(day, reflection, language);
    return { title: day.title ?? '', parts, isWhole: !isMissing && savedAt === null && !day.fromOurBible && isAllThere(parts) };
}

/** The quick play of Daily Readings on Home. The voice itself is in src/readings/readingsPlayer.ts. `date` is YYYY-MM-DD. */
export function useDailyReadingsPlayback(date: string) {
    const { language } = useApp();
    const { marks } = useReadingMarks(date);
    const { status, line } = useReadingsPlayer();
    const liturgicalColor = getLiturgicalColorHex(useLiturgicalDay(date, language).celebrations[0].colour);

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
