import { readJson, writeJson } from '../data-safety/safeStorage';
import { addDays, diffDays, localISODate } from './dates';

export interface SacredPrayerCompletion {
    date: string; // ISO date format "2025-12-05"
}

export interface SacredPrayerStats {
    currentStreak: number;
    longestStreak: number;
    totalCompletions: number;
}

const STORAGE_KEY = 'sacred_prayer_history';

/**
 * Get all sacred prayer completions from storage
 */
export function getSacredPrayerHistory(): SacredPrayerCompletion[] {
    return readJson<SacredPrayerCompletion[]>(STORAGE_KEY, []);
}

/**
 * Save a new sacred prayer completion. To record finished prayers, use `recordSacredCompletion`.
 */
export function saveSacredCompletion(date = localISODate()): void {
    try {
        const history = getSacredPrayerHistory();

        // Check if already completed that day
        const alreadyCompleted = history.some(
            completion => completion.date === date
        );

        if (!alreadyCompleted) {
            history.push({
                date
            });
            writeJson(STORAGE_KEY, history);
        }
    } catch (error) {
        console.error('Error saving sacred prayer completion:', error);
    }
}

/**
 * Calculate current streak
 */
export function calculateSacredCurrentStreak(): number {
    const history = getSacredPrayerHistory();
    if (history.length === 0) return 0;

    const uniqueDates = [...new Set(history.map(c => c.date))].sort().reverse();

    let streak = 0;
    const today = localISODate();

    // Check if today has a completion
    const hasCompletedToday = uniqueDates.includes(today);

    // Start counting from today if completed, otherwise from yesterday
    let checkDate = hasCompletedToday ? today : addDays(today, -1);

    for (const date of uniqueDates) {
        if (date === checkDate) {
            streak++;
            checkDate = addDays(checkDate, -1);
        } else {
            break;
        }
    }

    return streak;
}

/**
 * Calculate longest streak ever
 */
export function calculateSacredLongestStreak(): number {
    const history = getSacredPrayerHistory();
    if (history.length === 0) return 0;

    const uniqueDates = [...new Set(history.map(c => c.date))].sort();

    let longestStreak = 1;
    let currentStreak = 1;

    for (let i = 1; i < uniqueDates.length; i++) {
        // Check if dates are consecutive
        if (diffDays(uniqueDates[i - 1], uniqueDates[i]) === 1) {
            currentStreak++;
            longestStreak = Math.max(longestStreak, currentStreak);
        } else {
            currentStreak = 1;
        }
    }

    return longestStreak;
}

/**
 * Get sacred prayer stats
 */
export function getSacredStats(): SacredPrayerStats {
    return {
        currentStreak: calculateSacredCurrentStreak(),
        longestStreak: calculateSacredLongestStreak(),
        totalCompletions: getSacredPrayerHistory().length
    };
}

/**
 * Get completions for a specific month
 */
export function getSacredCompletionsForMonth(year: number, month: number): SacredPrayerCompletion[] {
    const history = getSacredPrayerHistory();
    const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
    return history.filter(completion => completion.date.startsWith(monthStr));
}

/**
 * Check if a specific date has a completion
 */
export function hasSacredCompletionOnDate(date: string): boolean {
    const history = getSacredPrayerHistory();
    return history.some(completion => completion.date === date);
}

/**
 * Helper to get the mystery type color associated with a specific date
 * (Used to match Rosary day coloring)
 */
export function getMysteryTypeForDate(dateStr: string): 'joyful' | 'sorrowful' | 'glorious' | 'luminous' {
    const dateObj = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = dateObj.getDay(); // 0 = Sunday

    const dayToMystery = {
        0: 'glorious',   // Sunday
        1: 'joyful',     // Monday
        2: 'sorrowful',  // Tuesday
        3: 'glorious',   // Wednesday
        4: 'luminous',   // Thursday
        5: 'sorrowful',  // Friday
        6: 'joyful'      // Saturday
    } as const;

    return dayToMystery[dayOfWeek as keyof typeof dayToMystery];
}
