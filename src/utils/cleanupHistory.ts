import type { MysterySetType } from '../types';
import { HISTORY_QUARANTINE_KEY } from '../data-safety/keyRegistry';
import { readJson, writeJson } from '../data-safety/safeStorage';
import { takeSnapshot } from '../data-safety/snapshots';
import type { PrayerCompletion } from './prayerHistory';

const STORAGE_KEY = 'rosary_prayer_history';
const validMysteryTypes: MysterySetType[] = ['joyful', 'sorrowful', 'glorious', 'luminous'];

function sortHistory() {
    const history = readJson<PrayerCompletion[]>(STORAGE_KEY, []);
    const isRosary = (completion: PrayerCompletion) => validMysteryTypes.includes(completion?.mysteryType);
    return {
        rosary: history.filter(isRosary),
        others: history.filter(completion => !isRosary(completion))
    };
}

/**
 * Clean up contaminated prayer history by moving out non-Rosary mystery types.
 * This fixes the bug where Sacred Prayer completions were being saved to rosary_prayer_history.
 *
 * Nothing is written unless there is something to move. The entries are not deleted:
 * after a snapshot, they are set aside in rosary_history_quarantine_v1. Never throws.
 */
export async function cleanupPrayerHistory(): Promise<{ removed: number; remaining: number }> {
    try {
        const { rosary, others } = sortHistory();
        if (others.length === 0) return { removed: 0, remaining: rosary.length };

        try {
            await takeSnapshot('before-reset');
        } catch (error) {
            // Safe to go on: the entries are set aside below, not deleted.
            console.warn('No snapshot before cleaning up prayer history:', error);
        }

        // Read again: a prayer may have been finished while the snapshot was saved.
        const latest = sortHistory();
        const unchanged = { removed: 0, remaining: latest.rosary.length };
        if (latest.others.length === 0) return unchanged;

        const setAside = readJson<PrayerCompletion[]>(HISTORY_QUARANTINE_KEY, []);
        if (!writeJson(HISTORY_QUARANTINE_KEY, [...setAside, ...latest.others])) return unchanged;
        if (!writeJson(STORAGE_KEY, latest.rosary)) return unchanged;

        console.log(`Cleaned up ${latest.others.length} invalid entries from prayer history`);
        return { removed: latest.others.length, remaining: latest.rosary.length };
    } catch (error) {
        console.error('Error cleaning up prayer history:', error);
        return { removed: 0, remaining: 0 };
    }
}
