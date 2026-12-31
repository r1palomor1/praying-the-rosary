/** Combines settings, field by field. The file wins in both modes, and fields nobody knows are kept. Pure. */
import { isFields, type Fields } from './counts';
import { MEDITATION_SILENCES, isReadingVoices, isVoiceNames } from '../utils/storage';
import { findKeyEntry } from './keyRegistry';
import type { SectionSummary } from './mergeBackup';

const oneOf = (...allowed: unknown[]) => (value: unknown) => allowed.includes(value);
const between = (low: number, high: number) => (value: unknown) => typeof value === 'number' && value >= low && value <= high;

/** What the app can use. A value from a file that is anything else would break a screen, so it is not taken. */
const USABLE_FIELD: Record<string, (value: unknown) => boolean> = {
    language: oneOf('en', 'es'),
    theme: oneOf('light', 'dark'),
    audioEnabled: oneOf(true, false),
    volume: between(0, 1),
    speechRate: between(0.5, 2),
    fontSize: oneOf('normal', 'large', 'xl'),
    mysteryLayout: oneOf('classic', 'cinematic'),
    announcement: oneOf('short', 'standard', 'full'),
    prayerVoice: oneOf('recorded', 'phone'),
    voiceNames: isVoiceNames,
    readingVoices: isReadingVoices,
    keepScreenOn: oneOf(true, false),
    beadVibration: oneOf(true, false),
    meditationSilence: oneOf(...MEDITATION_SILENCES),
    readIntentions: oneOf(true, false),
    enabled: oneOf(true, false),
};
const USABLE_TEXT: Record<string, (value: unknown) => boolean> = {
    rosary_language: oneOf('en', 'es'),
    announce_fruit_in_decades: oneOf('true', 'false'),
    rosary_highlight_preference: oneOf('true', 'false'),
    rosary_reminder_enabled: oneOf('true', 'false'),
};

function parseFields(raw: string | undefined): Fields {
    try {
        const value: unknown = JSON.parse(raw ?? '{}');
        return isFields(value) ? value : {};
    } catch {
        return {};
    }
}

const isSetting = (key: string) => {
    const entry = findKeyEntry(key);
    if (!entry?.includeInBackup) return false;
    return entry.group === 'settings' || (entry.group === 'ai' && entry.merge !== 'union-id');
};

/** In the summary, `file` counts the settings in the file and `added` those that change. */
export function mergeSettings(current: Record<string, string>, data: Record<string, unknown>, mode: 'merge' | 'replace'): { changes: Record<string, string>; counts: SectionSummary } {
    const changes: Record<string, string> = {};
    let inFile = 0;
    let changed = 0;

    for (const key of Object.keys(data).filter(isSetting)) {
        const value = data[key];
        if (isFields(value)) {
            const device = parseFields(current[key]);
            const usable = Object.entries(value).filter(([field, setting]) => USABLE_FIELD[field]?.(setting) ?? true);
            const different = usable.filter(([field, setting]) => JSON.stringify(device[field]) !== JSON.stringify(setting));
            inFile += usable.length;
            changed += different.length;
            if (different.length > 0) changes[key] = JSON.stringify({ ...device, ...Object.fromEntries(different) });
            continue;
        }
        if (value === null || value === undefined || value === '' || typeof value === 'object') continue;
        const text = String(value);
        if (!(USABLE_TEXT[key]?.(text) ?? true)) continue;
        inFile++;
        // The person's own words on this device are not a preference.
        const keepDevice = mode === 'merge' && findKeyEntry(key)?.merge === 'keep-device' && Boolean(current[key]);
        if (keepDevice || text === current[key]) continue;
        changed++;
        changes[key] = text;
    }
    return { changes, counts: { device: 0, file: inFile, after: 0, added: changed, lost: 0 } };
}
