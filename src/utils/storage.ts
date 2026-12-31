import type { UserSession, AppSettings, Language, ReadingVoices, VoiceNames } from '../types';
import { PROGRESS_ARCHIVE_KEY, UNREADABLE_MARK } from '../data-safety/keyRegistry';
import { readJson, writeJson, writeText } from '../data-safety/safeStorage';
import { addDays, localISODate, utcISODate } from './dates';
import { deviceLanguage } from './firstLanguage';

const STORAGE_KEYS = {
    SESSION: 'rosary_session',
    SETTINGS: 'rosary_settings',
    LANGUAGE: 'rosary_language',
    PRAYER_PROGRESS: 'rosary_prayer_progress'
} as const;

export interface PrayerProgress {
    mysteryType: string;
    currentStepIndex: number;
    /** The day it was saved. Versions before Phase 1.2 wrote the UTC day; now it is the local day. */
    date: string;
    language: string;
    /** The moment it was saved, in milliseconds. Missing in progress saved before Phase 1.2. */
    savedAt?: number;
    /** For a prayer begun on an earlier day and continued today: the moment it was left. */
    carriedFrom?: number;
    /** The person chose not to continue it, so it is no longer offered. */
    hidden?: boolean;
}

/** What a screen knows. The day and the time are added when it is saved, so they always agree. */
export type NewPrayerProgress = Omit<PrayerProgress, 'date' | 'savedAt' | 'hidden'>;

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

    return session.date === localISODate() && !session.completed;
}

/**
 * Save app settings to localStorage. Fields this version does not know, from a newer one or a backup, are kept.
 */
export function saveSettings(settings: AppSettings): void {
    writeJson(STORAGE_KEYS.SETTINGS, { ...loadSettings(), ...settings });
}

/**
 * Load app settings from localStorage
 */
export function loadSettings(): AppSettings | null {
    return readJson<AppSettings | null>(STORAGE_KEYS.SETTINGS, null);
}

/** In seconds, after a mystery was announced. */
export const MEDITATION_SILENCES = [0, 15, 30, 60] as const;

/** The settings the app itself uses. What else is stored with them is only kept. */
export type UsedSettings = Required<Pick<AppSettings, 'language' | 'theme' | 'audioEnabled' | 'volume' | 'speechRate' | 'fontSize' | 'mysteryLayout' | 'announcement' | 'prayerVoice' | 'voiceNames' | 'readingVoices' | 'keepScreenOn' | 'beadVibration' | 'meditationSilence' | 'readIntentions'>>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** For example { en: { leader: 'Samantha' } } */
export const isVoiceNames = (value: unknown): value is VoiceNames =>
    isObject(value) && Object.values(value).every((names) => isObject(names) && Object.values(names).every((name) => typeof name === 'string'));

/** For example { en: 'female' } */
export const isReadingVoices = (value: unknown): value is ReadingVoices =>
    isObject(value) && Object.values(value).every((voice) => voice === 'female' || voice === 'male' || voice === 'phone');

/** The saved settings. Whatever is missing or cannot be used comes from `other`. */
export function loadUsedSettings(other: UsedSettings): UsedSettings {
    const saved: Partial<Record<keyof AppSettings, unknown>> = loadSettings() ?? {};
    const oneOf = <T>(value: unknown, allowed: readonly T[], otherwise: T) => (allowed.includes(value as T) ? (value as T) : otherwise);
    const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
    return {
        language: oneOf(saved.language, ['en', 'es'], other.language),
        theme: 'dark', // The light theme is switched off
        audioEnabled: oneOf(saved.audioEnabled, [true, false], other.audioEnabled),
        volume: isNumber(saved.volume) ? saved.volume : other.volume,
        speechRate: isNumber(saved.speechRate) && saved.speechRate > 0 ? saved.speechRate : other.speechRate,
        fontSize: oneOf(saved.fontSize, ['normal', 'large', 'xl'], other.fontSize),
        mysteryLayout: oneOf(saved.mysteryLayout, ['classic', 'cinematic'], other.mysteryLayout),
        announcement: oneOf(saved.announcement, ['short', 'standard', 'full'], other.announcement),
        prayerVoice: oneOf(saved.prayerVoice, ['recorded', 'phone'], other.prayerVoice),
        voiceNames: isVoiceNames(saved.voiceNames) ? saved.voiceNames : other.voiceNames,
        readingVoices: isReadingVoices(saved.readingVoices) ? saved.readingVoices : other.readingVoices,
        keepScreenOn: oneOf(saved.keepScreenOn, [true, false], other.keepScreenOn),
        beadVibration: oneOf(saved.beadVibration, [true, false], other.beadVibration),
        meditationSilence: oneOf(saved.meditationSilence, MEDITATION_SILENCES, other.meditationSilence),
        readIntentions: oneOf(saved.readIntentions, [true, false], other.readIntentions),
    };
}

/**
 * Get default settings
 */
export function getDefaultSettings(): UsedSettings {
    return {
        language: deviceLanguage(),
        theme: 'dark',
        audioEnabled: true,
        volume: 0.8,
        speechRate: 0.85,
        fontSize: 'normal',
        mysteryLayout: 'cinematic',
        announcement: 'standard',
        prayerVoice: 'recorded',
        voiceNames: {},
        readingVoices: {},
        keepScreenOn: true,
        beadVibration: false,
        meditationSilence: 0,
        readIntentions: false,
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
export function savePrayerProgress(progress: NewPrayerProgress): void {
    // Store progress with mystery type in the key for independent tracking
    const key = `${STORAGE_KEYS.PRAYER_PROGRESS}_${progress.mysteryType}`;
    const stored = loadPrayerProgress(progress.mysteryType);
    let carriedFrom = progress.carriedFrom;

    if (stored && isFromToday(stored)) {
        carriedFrom ??= stored.carriedFrom;
    } else if (stored && progress.currentStepIndex < stored.currentStepIndex) {
        // A new prayer begins. Keep the place where the one from an earlier day was left.
        archivePrayerProgress(stored);
    } else if (stored && stored.currentStepIndex > 0 && progress.currentStepIndex > 1) {
        // The same prayer goes on after midnight. A new one would have been saved at step 1 before this.
        carriedFrom ??= progressTime(stored);
    }

    const now = new Date();
    const saved: PrayerProgress = { ...progress, date: localISODate(now), savedAt: now.getTime() };
    if (carriedFrom !== undefined) saved.carriedFrom = carriedFrom;
    writeJson(key, saved);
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

/** The latest unfinished prayer of each mystery that a new one replaced. */
export function loadProgressArchive(): Record<string, PrayerProgress> {
    return readJson<Record<string, PrayerProgress> | null>(PROGRESS_ARCHIVE_KEY, {}) ?? {};
}

/** Returns false if it could not be saved. */
export function archivePrayerProgress(progress: PrayerProgress): boolean {
    return writeJson(PROGRESS_ARCHIVE_KEY, { ...loadProgressArchive(), [progress.mysteryType]: progress });
}

/** Stops offering archived prayers, of one mystery or of all. They stay stored. */
export function hideArchivedProgress(mysteryType?: string): void {
    const archive = loadProgressArchive();
    const toHide = Object.values(archive).filter((entry) => !entry.hidden && (!mysteryType || entry.mysteryType === mysteryType));
    if (toHide.length === 0) return;
    toHide.forEach((entry) => { entry.hidden = true; });
    writeJson(PROGRESS_ARCHIVE_KEY, archive);
}

/** Moves a prayer in progress to the archive. */
export function putAwayProgress(mysteryType: string): void {
    const live = loadPrayerProgress(mysteryType);
    if (!live || !archivePrayerProgress(live)) return;
    localStorage.removeItem(`${STORAGE_KEYS.PRAYER_PROGRESS}_${mysteryType}`);
}

/** Stops offering a prayer as unfinished, but keeps it in progress. */
export function hideProgress(mysteryType: string): void {
    const live = loadPrayerProgress(mysteryType);
    if (live) writeJson(`${STORAGE_KEYS.PRAYER_PROGRESS}_${mysteryType}`, { ...live, hidden: true });
}

/** The stored keys of prayers in progress: not the archive, and never a copy of data that could not be read. */
export function prayerProgressKeys(): string[] {
    return Object.keys(localStorage).filter((key) =>
        key.startsWith(STORAGE_KEYS.PRAYER_PROGRESS) && key !== PROGRESS_ARCHIVE_KEY && !key.includes(UNREADABLE_MARK));
}

/**
 * Clear prayer progress for a specific mystery type, or all if not specified.
 * This is a choice to start over, so archived prayers are no longer offered either.
 */
export function clearPrayerProgress(mysteryType?: string): void {
    try {
        if (mysteryType) {
            // Clear specific mystery progress
            const key = `${STORAGE_KEYS.PRAYER_PROGRESS}_${mysteryType}`;
            localStorage.removeItem(key);
        } else {
            // Clear all prayer progress (all mystery types)
            prayerProgressKeys().forEach(key => localStorage.removeItem(key));
        }
        hideArchivedProgress(mysteryType);
    } catch (error) {
        console.error('Failed to clear prayer progress:', error);
    }
}

/**
 * When progress was saved. Versions before Phase 1.2 kept only the UTC day, so
 * for those it is the end of that day, the latest it can have been.
 */
export function progressTime(progress: PrayerProgress): number {
    if (progress.savedAt !== undefined) return progress.savedAt;
    if (!progress.date) return 0;
    return Math.min(Date.parse(`${addDays(progress.date, 1)}T00:00:00Z`) - 1, Date.now());
}

/** Whether progress was saved today, on the person's own clock. */
export function isFromToday(progress: PrayerProgress): boolean {
    const now = new Date();
    if (progress.savedAt !== undefined) {
        return localISODate(new Date(progress.savedAt)) === localISODate(now);
    }
    // Saved by an older version, which wrote the UTC day: at 7 PM Central that is already tomorrow.
    return progress.date === localISODate(now) || progress.date === utcISODate(now);
}

/**
 * Check if there's valid prayer progress for today for a specific mystery
 */
export function hasValidPrayerProgress(mysteryType?: string): boolean {
    const progress = loadPrayerProgress(mysteryType);
    return progress !== null && isFromToday(progress);
}

/** Where a prayer was left today. One from an earlier day does not count, also when it was finished. */
export function todaysStep(mysteryType: string): number {
    const progress = loadPrayerProgress(mysteryType);
    return progress && isFromToday(progress) ? progress.currentStepIndex : 0;
}
