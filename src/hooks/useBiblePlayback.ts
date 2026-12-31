import { useCallback } from 'react';
import { isChapterRead, readDays } from '../bible/bibleMarks';
import { getBiblePlayer, killBiblePlayback, playBible, resumeBible } from '../bible/biblePlayer';
import { BIBLE_WORDS } from '../bible/bibleScript';
import { useBiblePlayer } from '../bible/useBiblePlayer';
import { useApp } from '../context/AppContext';
import { dayOfPlan } from '../utils/biblePlans';
import { chaptersOf, isWhole, loadBibleDay, progressOfDay, type BibleReading } from '../utils/bibleReadings';
import { localISODate } from '../utils/dates';
import { getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { useBibleProgress } from './useBibleProgress';
import { useLiturgicalDay } from './useLiturgicalDay';
import { useTextOnDemand } from './useTextOnDemand';

const NO_READINGS: BibleReading[] = [];

/**
 * `partly`: something of the day could not be loaded, and the rest is being read.
 * `nothing-left`: the same, and the rest was read before.
 */
export type BiblePlayResult = 'started' | 'partly' | 'nothing-left' | 'stopped' | 'failed';

/** Fails when nothing could be loaded. When only a part is missing, the rest can still be read. */
async function loadSomeOfDay(...asked: Parameters<typeof loadBibleDay>): Promise<BibleReading[]> {
    const readings = await loadBibleDay(...asked);
    if (readings.every(({ status }) => status === 'failed')) throw new Error('Nothing of this day could be loaded');
    return readings;
}

/** The quick play of Bible in a Year on Home. The voice itself is in src/bible/biblePlayer.ts. */
export function useBiblePlayback(currentDay: number) {
    const { language } = useApp();
    const { plan, isChapterComplete, isDayComplete, isDayStarted, getChapterChunkProgress } = useBibleProgress();
    const { status, line } = useBiblePlayer();
    const liturgicalColor = getLiturgicalColorHex(useLiturgicalDay(localISODate(), language).celebrations[0].colour);

    // The text itself. Home shows how far a day is once it was begun, and that takes the text; otherwise it waits for a tap.
    const dayData = dayOfPlan(plan, currentDay);
    const { text, isLoading, getText, stopLoading } = useTextOnDemand(
        `bible|${plan}|${currentDay}|${language}`,
        () => loadSomeOfDay(dayData, language, BIBLE_WORDS[language]),
        isWhole,
        isDayStarted(currentDay),
    );
    const readings = text ?? NO_READINGS;

    const start = useCallback((readings: BibleReading[]): BiblePlayResult => {
        const isAllThere = isWhole(readings);
        // What is stored now, not at the tap
        const isAllRead = readings.flatMap(chaptersOf).every(({ title }) => isChapterRead(currentDay, title));
        if (isAllRead && !isAllThere && !readDays().includes(currentDay)) return 'nothing-left';
        playBible({ plan, day: currentDay, period: dayOfPlan(plan, currentDay).period, language, readings });
        return isAllThere ? 'started' : 'partly';
    }, [plan, currentDay, language]);

    /** Loads the text first if it is not there yet, and asks once more for what was missing. */
    const play = useCallback(async (): Promise<BiblePlayResult> => {
        const now = getBiblePlayer();
        if (now.status === 'playing') return 'started';
        if (now.status === 'paused' && now.id === 'all' && now.plan === plan && now.day === currentDay) {
            resumeBible();
            return 'started';
        }
        if (text && isWhole(text)) return start(text);
        const result = await getText();
        if (result.status === 'loaded') return start(result.text);
        return result.status === 'failed' && text ? start(text) : result.status;
    }, [text, getText, start, plan, currentDay]);

    return {
        isPlaying: status === 'playing',
        currentSubtitle: status === 'playing' ? line : null,
        play,
        stop: killBiblePlayback,
        isLoading,
        stopLoading,
        liturgicalColor,
        progressPercentage: isDayComplete(currentDay) ? 100
            : progressOfDay(readings, (title) => isChapterComplete(currentDay, title), (title) => getChapterChunkProgress(currentDay, title)),
    };
}
