import type { MysterySetType } from '../types';
import { localISODate } from './dates';
import { mysteryOfDay } from './mysteryOfDay';
import { mysterySets } from '../data/mysteries';

/**
 * Get the mystery set type for today
 */
export function getTodaysMystery(): MysterySetType {
    return mysteryOfDay(localISODate());
}

/**
 * Get the full mystery set data for a given type
 */
export function getMysterySet(type: MysterySetType) {
    return mysterySets.find(set => set.type === type);
}

/**
 * Get today's mystery set data
 */
export function getTodaysMysterySet() {
    const type = getTodaysMystery();
    return getMysterySet(type);
}

/**
 * Get formatted date string
 */
export function getFormattedDate(locale: string = 'en-US'): string {
    return new Date().toLocaleDateString(locale, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}
