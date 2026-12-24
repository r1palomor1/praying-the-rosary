/** Puts everything back to a restore point. What was stored just before is kept as a restore point too, so it can be undone. */
import { restoreSnapshot } from '../data-safety/snapshots';
import { readEverything } from '../data-safety/storeAll';
import { announceChanges, stopEverythingPlaying } from './dataRefresh';

/**
 * All or nothing: rejects, with nothing changed, when it does not work.
 * Returns the id of the restore point that undoes it.
 */
export async function goBackTo(id: number): Promise<number> {
    stopEverythingPlaying();
    const before = readEverything();
    const undoId = await restoreSnapshot(id);
    announceChanges([...Object.keys(before), ...Object.keys(readEverything())], { withProgress: true });
    return undoId;
}
