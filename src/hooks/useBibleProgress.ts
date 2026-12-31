import { useState, useEffect, useMemo } from 'react';
import { RESET_COPY_KEYS, addToArchive, hasProgress, isCoveredBy, readArchive, readJourney } from '../data-safety/bibleJourney';
import { JOURNEY_ARCHIVE_KEY } from '../data-safety/keyRegistry';
import { copiesOfUnreadable } from '../data-safety/mergeLists';
import { readJson } from '../data-safety/safeStorage';
import { readEverything, storeAll } from '../data-safety/storeAll';
import { chapterId as idOf, hasChapter } from '../utils/bibleChapterId';
import { getPlanDay, isYearRead } from '../utils/biblePlanDay';
import { BIBLE_PLAN_KEY, currentPlan, type BiblePlanId } from '../utils/biblePlans';
import { chaptersOf, isWhole, type BibleReading } from '../utils/bibleReadings';
import { diffDays, localISODate } from '../utils/dates';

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
    missedDays: number[]; // Array of missed day numbers based on start date
    /** The day to read, always 1 to 365. */
    planDay: number;
    /** All 365 days were read. */
    isYearComplete: boolean;
    markDayComplete: (day: number) => void;
    /** Marks the day when every reading of it was loaded and read. */
    completeDayIfRead: (day: number, readings: readonly BibleReading[]) => void;
    unmarkDay: (day: number) => void;
    isDayComplete: (day: number) => boolean;
    markChapterComplete: (day: number, chapterId: string) => void;
    unmarkChapter: (day: number, chapterId: string) => void;
    isChapterComplete: (day: number, chapterId: string) => boolean;
    /** Something of this day was read, but not all of it. */
    isDayStarted: (day: number) => boolean;
    getMissedDaysCount: () => number;
    getChapterChunkProgress: (day: number, chapterId: string) => number;
    saveChapterChunkProgress: (day: number, chapterId: string, chunkIndex: number) => void;
    clearChapterChunkProgress: (day: number, chapterId: string) => void;
}

export function useBibleProgress(): BibleProgress {
    // --- State ---
    const [bibleStartDate, setBibleStartDateState] = useState<string | null>(() => {
        return localStorage.getItem(BIBLE_START_DATE_KEY);
    });

    const [completedDays, setCompletedDays] = useState<number[]>(() => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_DAYS_KEY);
        const parsed = saved ? JSON.parse(saved) : [];
        return parsed;
    });

    const [completedChapters, setCompletedChaptersState] = useState<Record<number, string[]>>(() => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_CHAPTERS_KEY);
        const parsed = saved ? JSON.parse(saved) : {};
        return parsed;
    });

    const [plan, setPlan] = useState(currentPlan);

    // Read again each time, so that it is right after midnight too
    const today = localISODate();

    // Calculate Missed Days
    const missedDays = useMemo(() => {
        if (!bibleStartDate) return [];
        const missed: number[] = [];
        // Today is not missed yet
        const checkLimit = Math.min(diffDays(bibleStartDate, today) + 1, 366);
        for (let d = 1; d < checkLimit; d++) {
            if (!completedDays.includes(d)) {
                missed.push(d);
            }
        }
        return missed;
    }, [bibleStartDate, today, completedDays]);

    const planDay = useMemo(() => getPlanDay({ startDate: bibleStartDate, completedDays, today }), [bibleStartDate, completedDays, today]);
    const isYearComplete = useMemo(() => isYearRead(completedDays), [completedDays]);

    // --- Effects ---

    // 0. Listen for localStorage changes (when Settings modal updates the date)
    useEffect(() => {
        const handleStorageChange = () => {
            const newDate = localStorage.getItem(BIBLE_START_DATE_KEY);
            setBibleStartDateState(newDate);
        };

        // Listen for storage events (cross-tab) and custom events (same-tab)
        window.addEventListener('storage', handleStorageChange);
        window.addEventListener('bible-start-date-changed', handleStorageChange);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            window.removeEventListener('bible-start-date-changed', handleStorageChange);
        };
    }, []);

    // 0.5. Sync cross-component state and focus state for completions
    useEffect(() => {
        const syncCompletions = () => {
            const savedDays = localStorage.getItem(BIBLE_COMPLETED_DAYS_KEY);
            if (savedDays) {
                setCompletedDays(JSON.parse(savedDays));
            } else {
                setCompletedDays([]);
            }

            const savedChapters = localStorage.getItem(BIBLE_COMPLETED_CHAPTERS_KEY);
            if (savedChapters) {
                setCompletedChaptersState(JSON.parse(savedChapters));
            } else {
                setCompletedChaptersState({});
            }
            setPlan(currentPlan());
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                syncCompletions();
            }
        };

        window.addEventListener('bible-progress-updated', syncCompletions);
        window.addEventListener('focus', syncCompletions);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener('bible-progress-updated', syncCompletions);
            window.removeEventListener('focus', syncCompletions);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);




    // --- Actions ---

    const markDayComplete = (day: number) => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_DAYS_KEY);
        const prev = saved ? JSON.parse(saved) : [];
        if (prev.includes(day)) return; // Already complete

        const newCompleted = [...prev, day].sort((a, b) => a - b);

        localStorage.setItem(BIBLE_COMPLETED_DAYS_KEY, JSON.stringify(newCompleted));
        setCompletedDays(newCompleted);
        window.dispatchEvent(new Event('bible-progress-updated'));
    };

    const unmarkDay = (day: number) => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_DAYS_KEY);
        const prev = saved ? JSON.parse(saved) : [];
        const newCompleted = prev.filter((d: number) => d !== day);

        localStorage.setItem(BIBLE_COMPLETED_DAYS_KEY, JSON.stringify(newCompleted));
        setCompletedDays(newCompleted);
        window.dispatchEvent(new Event('bible-progress-updated'));
    };

    const markChapterComplete = (day: number, chapterId: string) => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_CHAPTERS_KEY);
        const prev = saved ? JSON.parse(saved) : {};
        const dayChapters = prev[day] || [];
        if (hasChapter(dayChapters, chapterId)) return;

        const updated = { ...prev, [day]: [...dayChapters, chapterId] };

        localStorage.setItem(BIBLE_COMPLETED_CHAPTERS_KEY, JSON.stringify(updated));
        setCompletedChaptersState(updated);
        // Clear sub-chapter chunk progress upon full completion
        clearChapterChunkProgress(day, chapterId);
        window.dispatchEvent(new Event('bible-progress-updated'));
    };

    const unmarkChapter = (day: number, chapterId: string) => {
        const saved = localStorage.getItem(BIBLE_COMPLETED_CHAPTERS_KEY);
        const prev = saved ? JSON.parse(saved) : {};
        const dayChapters = prev[day] || [];
        if (!hasChapter(dayChapters, chapterId)) return;

        const updated = { ...prev, [day]: dayChapters.filter((title: string) => idOf(title) !== idOf(chapterId)) };
        localStorage.setItem(BIBLE_COMPLETED_CHAPTERS_KEY, JSON.stringify(updated));
        setCompletedChaptersState(updated);
        window.dispatchEvent(new Event('bible-progress-updated'));
    };

    // Looks at what is stored now: reading goes on after the screen was left
    const completeDayIfRead = (day: number, readings: readonly BibleReading[]) => {
        if (!isWhole(readings)) return;
        const read = readJson<Record<string, string[]> | null>(BIBLE_COMPLETED_CHAPTERS_KEY, null)?.[day] ?? [];
        if (readings.flatMap(chaptersOf).every(({ title }) => hasChapter(read, title))) markDayComplete(day);
    };

    const isDayComplete = (day: number) => completedDays.includes(day);

    // It's also complete if the day is fully complete, to avoid edge cases.
    const isChapterComplete = (day: number, chapterId: string) =>
        isDayComplete(day) || hasChapter(completedChapters[day], chapterId);

    const getMissedDaysCount = () => missedDays.length;

    const getChapterChunkProgress = (day: number, chapterId: string): number => {
        try {
            const saved = localStorage.getItem(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY);
            if (!saved) return -1;
            const progress = JSON.parse(saved);
            const val = progress[`${day}_${chapterId}`];
            const result = typeof val === 'number' ? val : -1;
            return result;
        } catch (e) {
            console.error('Error getting chapter progress:', e);
            return -1;
        }
    };

    const isDayStarted = (day: number): boolean => {
        if (isDayComplete(day)) return false;
        if ((completedChapters[day] || []).length > 0) return true;
        return Object.keys(readJson<Record<string, number> | null>(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY, null) ?? {}).some((key) => key.startsWith(`${day}_`));
    };

    const saveChapterChunkProgress = (day: number, chapterId: string, chunkIndex: number) => {
        try {
            const saved = localStorage.getItem(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY);
            const progress = saved ? JSON.parse(saved) : {};
            const key = `${day}_${chapterId}`;
            progress[key] = chunkIndex;
            localStorage.setItem(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY, JSON.stringify(progress));
            window.dispatchEvent(new Event('bible-progress-updated'));
        } catch (e) {
            console.error('Failed to save chapter chunk progress', e);
        }
    };

    const clearChapterChunkProgress = (day: number, chapterId: string) => {
        try {
            const saved = localStorage.getItem(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY);
            if (!saved) return;
            const progress = JSON.parse(saved);
            // Its place in the other language too: a place is only right in its own text, but the chapter is the same
            for (const key of Object.keys(progress)) {
                if (key.startsWith(`${day}_`) && idOf(key.slice(`${day}_`.length)) === idOf(chapterId)) delete progress[key];
            }
            localStorage.setItem(BIBLE_CHAPTER_CHUNK_PROGRESS_KEY, JSON.stringify(progress));
            window.dispatchEvent(new Event('bible-progress-updated'));
        } catch (e) {
            console.error('Failed to clear chapter chunk progress', e);
        }
    };

    return {
        bibleStartDate,
        plan,
        completedDays,
        completedChapters,
        missedDays,
        planDay,
        isYearComplete,
        markDayComplete,
        completeDayIfRead,
        unmarkDay,
        isDayComplete,
        markChapterComplete,
        unmarkChapter,
        isChapterComplete,
        isDayStarted,
        getMissedDaysCount,
        getChapterChunkProgress,
        saveChapterChunkProgress,
        clearChapterChunkProgress,
    };
}
