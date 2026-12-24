import type { UserSession, AppSettings, Language } from '../types';
import { UNREADABLE_MARK } from '../data-safety/keyRegistry';
import { readJson, writeJson, writeText } from '../data-safety/safeStorage';

const STORAGE_KEYS = {
    SESSION: 'rosary_session',
    SETTINGS: 'rosary_settings',
    LANGUAGE: 'rosary_language',
    PRAYER_PROGRESS: 'rosary_prayer_progress'
} as const;

export interface PrayerProgress {
    mysteryType: string;
    currentStepIndex: number;
    date: string;
    language: string;
}

/**
 * Save user session to localStorage
 */
export function saveSession(session: UserSession): void {
    writeJson(STORAGE_KEYS.SESSION, session);
}

/**
 * Load user session from localStorage
 */
export function loadSession(): UserSession | null {
    return readJson<UserSession | null>(STORAGE_KEYS.SESSION, null);
}

/**
 * Clear user session from localStorage
 */
export function clearSession(): void {
    try {
        localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch (error) {
        console.error('Failed to clear session:', error);
    }
}

/**
 * Check if there's an active session for today
 */
export function hasActiveSession(): boolean {
    const session = loadSession();
    if (!session) return false;

    const today = new Date().toISOString().split('T')[0];
    return session.date === today && !session.completed;
}

/**
 * Save app settings to localStorage
 */
export function saveSettings(settings: AppSettings): void {
    writeJson(STORAGE_KEYS.SETTINGS, settings);
}

/**
 * Load app settings from localStorage
 */
export function loadSettings(): AppSettings | null {
    return readJson<AppSettings | null>(STORAGE_KEYS.SETTINGS, null);
}

/**
 * Get default settings
 */
export function getDefaultSettings(): AppSettings {
    return {
        language: 'en',
        theme: 'dark',
        audioEnabled: true,
        volume: 0.8,
        fontSize: 'normal'
    };
}

/**
 * Save language preference
 */
export function saveLanguage(language: Language): void {
    writeText(STORAGE_KEYS.LANGUAGE, language);
}

/**
 * Load language preference
 */
export function loadLanguage(): Language | null {
    try {
        const lang = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
        return (lang === 'en' || lang === 'es') ? lang : null;
    } catch (error) {
        console.error('Failed to load language:', error);
        return null;
    }
}

/**
 * Save prayer progress (current step in prayer flow)
 * Now supports per-mystery storage
 */
export function savePrayerProgress(progress: PrayerProgress): void {
    // Store progress with mystery type in the key for independent tracking
    const key = `${STORAGE_KEYS.PRAYER_PROGRESS}_${progress.mysteryType}`;
    writeJson(key, progress);
}

/**
 * Load prayer progress for a specific mystery type
 */
export function loadPrayerProgress(mysteryType?: string): PrayerProgress | null {
    if (mysteryType) {
        // Load progress for specific mystery
        const key = `${STORAGE_KEYS.PRAYER_PROGRESS}_${mysteryType}`;
        return readJson<PrayerProgress | null>(key, null);
    }
    // Legacy: try to load from old single-key storage
    return readJson<PrayerProgress | null>(STORAGE_KEYS.PRAYER_PROGRESS, null);
}

/**
 * Clear prayer progress for a specific mystery type, or all if not specified
 */
export function clearPrayerProgress(mysteryType?: string): void {
    try {
        if (mysteryType) {
            // Clear specific mystery progress
            const key = `${STORAGE_KEYS.PRAYER_PROGRESS}_${mysteryType}`;
            localStorage.removeItem(key);
        } else {
            // Clear all prayer progress (all mystery types), but never a copy of data that could not be read
            const keys = Object.keys(localStorage);
            keys.forEach(key => {
                if (key.startsWith(STORAGE_KEYS.PRAYER_PROGRESS) && !key.includes(UNREADABLE_MARK)) {
                    localStorage.removeItem(key);
                }
            });
        }
    } catch (error) {
        console.error('Failed to clear prayer progress:', error);
    }
}

/**
 * Check if there's valid prayer progress for today for a specific mystery
 */
export function hasValidPrayerProgress(mysteryType?: string): boolean {
    const progress = loadPrayerProgress(mysteryType);
    if (!progress) return false;

    const today = new Date().toISOString().split('T')[0];
    return progress.date === today;
}
