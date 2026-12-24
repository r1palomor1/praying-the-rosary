/** What every change of stored data from outside a screen has in common: audio stops first, screens read again after. */
import { notifyDataChanged, type DataTopic } from '../data-safety/dataEvents';
import { findKeyEntry } from '../data-safety/keyRegistry';
import { killBiblePlayback } from '../hooks/useBiblePlayback';
import { killDailyReadingsPlayback } from '../hooks/useDailyReadingsPlayback';
import { ttsManager } from '../utils/ttsManager';

/** Stops prayers and readings, so that nothing is saved while the stored data is changed. Never throws. */
export function stopEverythingPlaying(): void {
    for (const stop of [killBiblePlayback, killDailyReadingsPlayback, () => notifyDataChanged(['audio']), () => ttsManager.stop()]) {
        try {
            stop();
        } catch (error) {
            // Not every device can speak. That must not stand in the way of someone's data.
            console.warn('Audio could not be stopped:', error);
        }
    }
}

/**
 * Tells the screens which stored keys were changed.
 *
 * `withProgress` also sends prayers in progress back to what is stored now. A
 * prayer screen then opens again, and closes a settings window opened in it.
 */
export function announceChanges(keys: string[], { withProgress = false } = {}): void {
    const topics = new Set<DataTopic>();
    for (const key of keys) {
        const group = findKeyEntry(key)?.group;
        if (group && (group !== 'progress' || withProgress)) topics.add(group);
    }
    notifyDataChanged([...topics]);

    if (keys.some((key) => key.startsWith('bible_'))) {
        window.dispatchEvent(new Event('bible-progress-updated'));
        window.dispatchEvent(new Event('bible-start-date-changed'));
    }
}
