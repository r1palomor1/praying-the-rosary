/** Switches between Bible journeys. The one that was current is always kept in the past journeys. */
import { RESET_COPY_KEYS, readArchive, readJourney, switchTo, type ArchivedJourney, type BibleJourney } from '../data-safety/bibleJourney';
import { JOURNEY_ARCHIVE_KEY } from '../data-safety/keyRegistry';
import { copiesOfUnreadable } from '../data-safety/mergeLists';
import { readEverything, storeAll } from '../data-safety/storeAll';
import { announceChanges, stopEverythingPlaying } from './dataRefresh';

export const pastJourneys = (): ArchivedJourney[] => readArchive({ [JOURNEY_ARCHIVE_KEY]: localStorage.getItem(JOURNEY_ARCHIVE_KEY) });

export const currentJourney = (): BibleJourney => readJourney(readEverything());

/** Returns false, with nothing changed, when there is not enough room. */
function switchJourney(journey: BibleJourney, alsoStore: Record<string, null> = {}): boolean {
    stopEverythingPlaying();
    const now = new Date();
    const stored = readEverything();
    const changes = { ...switchTo(stored, journey, now.toISOString()), ...alsoStore };
    try {
        storeAll({ ...copiesOfUnreadable(stored, Object.keys(changes), now.getTime()), ...changes });
    } catch (error) {
        console.error('The Bible journey could not be changed:', error);
        return false;
    }
    announceChanges(Object.keys(changes));
    return true;
}

export const makeCurrentJourney = (journey: ArchivedJourney): boolean =>
    switchJourney({
        start_date: journey.start_date,
        completed_days: journey.completed_days,
        completed_chapters: journey.completed_chapters,
        ...(journey.chunk_progress && { chunk_progress: journey.chunk_progress }),
    });

/** "Restore Bible Progress": brings back the journey from before the last Bible reset. */
export function restoreBibleBackup(): boolean {
    const copy = readJourney(readEverything(), RESET_COPY_KEYS);
    return switchJourney(copy, Object.fromEntries(Object.values(RESET_COPY_KEYS).map((key) => [key, null])));
}
