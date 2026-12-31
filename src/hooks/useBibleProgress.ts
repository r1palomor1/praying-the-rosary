import { useCallback, useEffect, useMemo, useState } from 'react';
import { RESET_COPY_KEYS, addToArchive, hasProgress, isCoveredBy, readArchive, readJourney } from '../data-safety/bibleJourney';
import { completeDayIfRead, isDayBegun, markChapter, markDay, placeOf, readChapters, readDays, savePlace } from '../bible/bibleMarks';
import { catchUpFrom } from '../bible/catchUpPlace';
import { CATCH_UP_KEY, JOURNEY_ARCHIVE_KEY } from '../data-safety/keyRegistry';
import { copiesOfUnreadable } from '../data-safety/mergeLists';
import { readEverything, storeAll } from '../data-safety/storeAll';
import { hasChapter } from '../utils/bibleChapterId';
import { getPlanDay, isYearRead, missedDaysOf, openDaysOf } from '../utils/biblePlanDay';
import { BIBLE_PLAN_KEY, currentPlan, type BiblePlanId } from '../utils/biblePlans';
import type { BibleReading } from '../utils/bibleReadings';
import { localISODate } from '../utils/dates';

// Key for localStorage
export const BIBLE_START_DATE_KEY = 'bible_start_date';
export const BIBLE_COMPLETED_DAYS_KEY = 'bible_completed_days';
export const BIBLE_COMPLETED_CHAPTERS_KEY = 'bible_completed_chapters';
export const BIBLE_CHAPTER_CHUNK_PROGRESS_KEY = 'bible_chapter_chunk_progress';
export const BIBLE_BACKUP_DAYS_KEY = 'bible_backup_days';
export const BIBLE_BACKUP_CHAPTERS_KEY = 'bible_backup_chapters';
export const BIBLE_BACKUP_START_DATE_KEY = 'bible_backup_start_date';
export const BIBLE_BACKUP_TIMESTAMP_KEY = 'bible_backup_timestamp';
export const BIBLE_BACKUP_PLAN_KEY = 'bible_backup_plan';
export const BIBLE_COMPLETION_HISTORY_KEY = 'bible_completion_history';

export const hasBibleBackup = (): boolean => {
    return localStorage.getItem(BIBLE_BACKUP_DAYS_KEY) !== null ||
        localStorage.getItem(BIBLE_BACKUP_CHAPTERS_KEY) !== null;
};

export const getBibleBackupDate = (): string | null => {
    return localStorage.getItem(BIBLE_BACKUP_TIMESTAMP_KEY);
};

/**
 * Clears the Bible journey and starts a new one today. What was read goes to the
 * safety backup, and the journey that was in there goes to the past journeys.
 * Returns false, with nothing changed, when there is not enough room.
 */
export const resetBibleProgress = (alsoStore: Record<string, string> = {}): boolean => {
    const now = new Date();
    const stored = readEverything();
    const changes: Record<string, string | null> = {
        ...alsoStore,
        [BIBLE_COMPLETED_DAYS_KEY]: null,
        [BIBLE_COMPLETED_CHAPTERS_KEY]: null,
        [BIBLE_CHAPTER_CHUNK_PROGRESS_KEY]: null,
        // Automatically reset start date to today when wiping progress so they don't have instant missed days
        [BIBLE_START_DATE_KEY]: localISODate(now),
        [CATCH_UP_KEY]: null,
    };

    // Only overwrite the safety backup if there is actually progress to save.
    // This prevents accidental double-clicks from destroying a good backup with an empty one.
    const current = readJourney(stored);
    if (hasProgress(current)) {
        const olderCopy = readJourney(stored, RESET_COPY_KEYS);
        if (hasProgress(olderCopy) && !isCoveredBy(olderCopy, current)) {
            changes[JOURNEY_ARCHIVE_KEY] = JSON.stringify(addToArchive(readArchive(stored), olderCopy, now.toISOString()));
        }
        changes[BIBLE_BACKUP_DAYS_KEY] = stored[BIBLE_COMPLETED_DAYS_KEY] ?? null;
        changes[BIBLE_BACKUP_CHAPTERS_KEY] = stored[BIBLE_COMPLETED_CHAPTERS_KEY] ?? null;
        changes[BIBLE_BACKUP_START_DATE_KEY] = stored[BIBLE_START_DATE_KEY] ?? null;
        changes[BIBLE_BACKUP_TIMESTAMP_KEY] = now.toISOString();
        // The chosen plan stays. The copy has to know with which plan its days were counted.
        changes[BIBLE_BACKUP_PLAN_KEY] = stored[BIBLE_PLAN_KEY] ?? null;
    }

    try {
        storeAll({ ...copiesOfUnreadable(stored, Object.keys(changes), now.getTime()), ...changes });
    } catch (error) {
        console.error('The Bible could not be reset:', error);
        return false;
    }

    // Notify app to sink states globally
    window.dispatchEvent(new Event('bible-progress-updated'));
    window.dispatchEvent(new Event('bible-start-date-changed'));
    return true;
};

/** After the last day: records the finished journey, and starts a new one. */
export const archiveAndRestartBible = (): boolean => {
    const finished = localStorage.getItem(BIBLE_COMPLETION_HISTORY_KEY);
    const history = finished ? JSON.parse(finished) : [];
    const today = localISODate();
    history.push({ start_date: localStorage.getItem(BIBLE_START_DATE_KEY) || today, completion_date: today });
    return resetBibleProgress({ [BIBLE_COMPLETION_HISTORY_KEY]: JSON.stringify(history) });
};

export interface BibleProgress {
    bibleStartDate: string | null; // ISO Date string (YYYY-MM-DD)
    /** The plan that says what is read on a day. */
    plan: BiblePlanId;
    completedDays: number[]; // Array of day numbers (1-365)
    completedChapters: Record<number, string[]>; // Map of day -> array of completed chapter titles, each in the language in which it was read
    /** The days before today that were not read, and that are asked for. */
    missedDays: number[];
    /** The same with the days that wait since "Go on with today" in Catch up. */
    openDays: number[];
    /** After "Go on with today": the day from which the plan counts. */
    fromDay: number | null;
    /** The day to read, always 1 to 365. */
    planDay: number;
    /** All 365 days were read. */
    isYearComplete: boolean;
    markDayComplete: (day: number) => void;
    /** Marks the day when every reading of it was loaded and read. */
    completeDayIfRead: (day: number, readings: readonly BibleReading[]) => void;
    isDayComplete: (day: number) => boolean;
    markChapterComplete: (day: number, chapterId: string) => void;
    isChapterComplete: (day: number, chapterId: string) => boolean;
    /** Something of this day was read, but not all of it. */
    isDayStarted: (day: number) => boolean;
    getChapterChunkProgress: (day: number, chapterId: string) => number;
    saveChapterChunkProgress: (day: number, chapterId: string, chunkIndex: number) => void;
}

const storedFromDay = () => catchUpFrom(localStorage.getItem(CATCH_UP_KEY), localStorage.getItem(BIBLE_START_DATE_KEY));

/** The one from before when nothing changed, so that a place in a chapter that is saved does not draw everything again. */
const sameOr = <T,>(before: T, now: T): T => (JSON.stringify(before) === JSON.stringify(now) ? before : now);

export function useBibleProgress(): BibleProgress {
    const [bibleStartDate, setBibleStartDate] = useState(() => localStorage.getItem(BIBLE_START_DATE_KEY));
    const [fromDay, setFromDay] = useState(storedFromDay);
    const [completedDays, setCompletedDays] = useState(readDays);
    const [completedChapters, setCompletedChapters] = useState<Record<number, string[]>>(readChapters);
    const [plan, setPlan] = useState(currentPlan);

    // Read again each time, so that it is right after midnight too
    const today = localISODate();

    const place = useMemo(() => ({ startDate: bibleStartDate, completedDays, today, fromDay }), [bibleStartDate, completedDays, today, fromDay]);
    const missedDays = useMemo(() => missedDaysOf(place), [place]);
    const openDays = useMemo(() => openDaysOf(place), [place]);
    const planDay = useMemo(() => getPlanDay(place), [place]);
    const isYearComplete = useMemo(() => isYearRead(completedDays), [completedDays]);

    // Read again after every change, also one from another screen or another tab, and after the phone was put away
    useEffect(() => {
        const readAgain = () => {
            setBibleStartDate(localStorage.getItem(BIBLE_START_DATE_KEY));
            setFromDay(storedFromDay());
            setCompletedDays((now) => sameOr(now, readDays()));
            setCompletedChapters((now) => sameOr(now, readChapters()));
            setPlan(currentPlan());
        };
        const readWhenSeen = () => { if (document.visibilityState === 'visible') readAgain(); };
        const events = ['bible-progress-updated', 'bible-start-date-changed', 'storage', 'focus'];
        for (const name of events) window.addEventListener(name, readAgain);
        document.addEventListener('visibilitychange', readWhenSeen);
        return () => {
            for (const name of events) window.removeEventListener(name, readAgain);
            document.removeEventListener('visibilitychange', readWhenSeen);
        };
    }, []);

    const isDayComplete = useCallback((day: number) => completedDays.includes(day), [completedDays]);

    // It's also complete if the day is fully complete, to avoid edge cases.
    const isChapterComplete = (day: number, chapterId: string) =>
        isDayComplete(day) || hasChapter(completedChapters[day], chapterId);

    return {
        bibleStartDate,
        plan,
        completedDays,
        completedChapters,
        missedDays,
        openDays,
        fromDay,
        planDay,
        isYearComplete,
        markDayComplete: markDay,
        completeDayIfRead,
        isDayComplete,
        markChapterComplete: markChapter,
        isChapterComplete,
        isDayStarted: isDayBegun,
        getChapterChunkProgress: placeOf,
        saveChapterChunkProgress: savePlace,
    };
}
