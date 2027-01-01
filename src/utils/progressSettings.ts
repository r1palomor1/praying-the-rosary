/**
 * Progress tracking settings - start dates for goal calculations
 */

import { writeText } from '../data-safety/safeStorage';

const ROSARY_START_DATE_KEY = 'rosary_start_date';
const SACRED_START_DATE_KEY = 'sacred_start_date';
const BIBLE_START_DATE_KEY = 'bible_start_date';

export interface ProgressSettings {
    rosaryStartDate: string | null; // YYYY-MM-DD format
    sacredStartDate: string | null; // YYYY-MM-DD format
    bibleStartDate: string | null; // YYYY-MM-DD format
}

/**
 * Get rosary start date
 */
export function getRosaryStartDate(): string | null {
    try {
        return localStorage.getItem(ROSARY_START_DATE_KEY);
    } catch {
        return null;
    }
}

/**
 * Set rosary start date
 */
export function setRosaryStartDate(date: string | null): void {
    try {
        if (date) {
            writeText(ROSARY_START_DATE_KEY, date);
        } else {
            localStorage.removeItem(ROSARY_START_DATE_KEY);
        }
    } catch (e) {
        console.error('Failed to save rosary start date:', e);
    }
}

/**
 * Get sacred prayers start date
 */
export function getSacredStartDate(): string | null {
    try {
        return localStorage.getItem(SACRED_START_DATE_KEY);
    } catch {
        return null;
    }
}

/**
 * Set sacred prayers start date
 */
export function setSacredStartDate(date: string | null): void {
    try {
        if (date) {
            writeText(SACRED_START_DATE_KEY, date);
        } else {
            localStorage.removeItem(SACRED_START_DATE_KEY);
        }
    } catch (e) {
        console.error('Failed to save sacred start date:', e);
    }
}

/**
 * Get bible in a year start date
 */
export function getBibleStartDate(): string | null {
    try {
        return localStorage.getItem(BIBLE_START_DATE_KEY);
    } catch {
        return null;
    }
}

/**
 * Set bible in a year start date
 */
export function setBibleStartDate(date: string | null): void {
    try {
        if (date) {
            writeText(BIBLE_START_DATE_KEY, date);
        } else {
            localStorage.removeItem(BIBLE_START_DATE_KEY);
        }
        // Dispatch custom event to notify hook of change
        window.dispatchEvent(new Event('bible-start-date-changed'));
    } catch (e) {
        console.error('Failed to save bible start date:', e);
    }
}

/**
 * Get all progress settings
 */
export function getProgressSettings(): ProgressSettings {
    return {
        rosaryStartDate: getRosaryStartDate(),
        sacredStartDate: getSacredStartDate(),
        bibleStartDate: getBibleStartDate()
    };
}
