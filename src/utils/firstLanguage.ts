/** The language before the app's settings are loaded, or when they cannot be. Never throws. */
import type { Language } from '../types';

/** The language in the saved settings, or `null` when none was ever chosen. */
export function savedLanguage(): Language | null {
    try {
        const settings: unknown = JSON.parse(localStorage.getItem('rosary_settings') ?? 'null');
        const language = (settings as { language?: unknown } | null)?.language;
        return language === 'en' || language === 'es' ? language : null;
    } catch {
        return null;
    }
}

/**
 * True for someone who opens the app for the first time. Settings that are there
 * but cannot be read belong to someone who already uses it: nothing is asked then.
 */
export function needsLanguageChoice(): boolean {
    try {
        const saved = localStorage.getItem('rosary_settings');
        if (saved === null) return true;
        const settings = JSON.parse(saved) as { language?: unknown } | null;
        return !settings?.language;
    } catch {
        return false;
    }
}

/** The language this phone or computer is set to. */
export function deviceLanguage(): Language {
    return /^es\b/i.test(navigator.language ?? '') ? 'es' : 'en';
}
