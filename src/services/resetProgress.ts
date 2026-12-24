/**
 * "Reset Rosary & Sacred Prayers" in Settings: the same from every screen.
 *
 * It clears only prayers in progress. History, streaks, start dates and the
 * "Prayed" marks of today are never touched.
 */
import { notifyDataChanged } from '../data-safety/dataEvents';
import { PROGRESS_ARCHIVE_KEY } from '../data-safety/keyRegistry';
import { readJson, writeJson, writeText } from '../data-safety/safeStorage';
import { takeSnapshot } from '../data-safety/snapshots';
import { clearPrayerProgress, clearSession, loadProgressArchive, prayerProgressKeys, type PrayerProgress } from '../utils/storage';

const SESSION_KEY = 'rosary_session';
const CONTINUOUS_KEY = 'continuous_mode_active';

const parse = (raw: string): PrayerProgress | null => {
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
};

/** Brings back a prayer in progress, unless the person has prayed further since the reset. */
function bringBackProgress(key: string, raw: string): void {
    const now = readJson<PrayerProgress | null>(key, null);
    if (now && now.currentStepIndex > (parse(raw)?.currentStepIndex ?? -1)) return;
    writeText(key, raw);
}

/** Offers the archived prayers again that the reset hid, unless a newer one took their place. */
function bringBackArchive(before: Record<string, PrayerProgress>): void {
    const archive = loadProgressArchive();
    for (const [mysteryType, entry] of Object.entries(before)) {
        const now = archive[mysteryType];
        const isSame = now?.savedAt === entry.savedAt && now?.date === entry.date && now?.currentStepIndex === entry.currentStepIndex;
        if (!now || isSame) archive[mysteryType] = entry;
    }
    writeJson(PROGRESS_ARCHIVE_KEY, archive);
}

/**
 * Clears every prayer in progress and refreshes the screens. The returned
 * function undoes it: it brings back only what was cleared here.
 */
export function resetInProgressPrayers(): () => void {
    // Extra safety. The copy is made now and saved in the background; Undo does not need it.
    takeSnapshot('before-reset').catch((error) => console.warn('No snapshot was saved before the reset:', error));

    const read = (key: string) => localStorage.getItem(key);
    const progress = prayerProgressKeys().map((key) => [key, read(key) ?? ''] as const);
    const others = [SESSION_KEY, CONTINUOUS_KEY].map((key) => [key, read(key)] as const);
    const archive = loadProgressArchive();

    clearPrayerProgress();
    clearSession();
    localStorage.removeItem(CONTINUOUS_KEY);
    notifyDataChanged(['progress']);

    return () => {
        progress.forEach(([key, raw]) => bringBackProgress(key, raw));
        others.forEach(([key, raw]) => {
            if (raw !== null && read(key) === null) writeText(key, raw);
        });
        if (Object.keys(archive).length > 0) bringBackArchive(archive);
        notifyDataChanged(['progress']);
    };
}
