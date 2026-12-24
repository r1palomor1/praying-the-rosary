/** Imports a backup file, and undoes that import. The screens only show; everything that is stored happens here. */
import { makeUndoRecord, planUndo, readUndoRecord, type ImportUndoRecord } from '../data-safety/importUndo';
import { IMPORT_UNDO_KEY, PRE_IMPORT_KEY } from '../data-safety/keyRegistry';
import { planImport, type ImportChoices, type ImportSummary } from '../data-safety/mergeBackup';
import { isFullError } from '../data-safety/safeStorage';
import { takeSnapshot } from '../data-safety/snapshots';
import { readEverything, storeAll } from '../data-safety/storeAll';
import { BackupManager, type BackupData } from '../utils/backupManager';
import { announceChanges, stopEverythingPlaying } from './dataRefresh';

export type ImportResult = { ok: true; summary: ImportSummary } | { ok: false; reason: 'storage-full' | 'failed' };

/** All or nothing: when something does not fit, the device is as it was. */
export async function importBackup(backup: BackupData, choices: ImportChoices): Promise<ImportResult> {
    stopEverythingPlaying();
    try {
        await takeSnapshot('before-import');
    } catch (error) {
        // Safe to go on: the record below undoes the import without it.
        console.warn('No snapshot was saved before the import:', error);
    }

    try {
        // Read now, not before the snapshot: something may have been saved in between. Nothing is awaited from here on.
        const now = Date.now();
        const current = readEverything();
        const { writes, removes, summary } = planImport(current, backup, choices, now);
        if (summary.bible.needsChoice && !choices.bible) throw new Error('A Bible journey must be chosen first');

        const changes: Record<string, string | null> = { ...writes, ...Object.fromEntries(removes.map((key) => [key, null])) };
        if (Object.keys(changes).length > 0) {
            storeAll({
                [IMPORT_UNDO_KEY]: JSON.stringify(makeUndoRecord(current, changes, now)),
                [PRE_IMPORT_KEY]: BackupManager.preImportCopy(),
                ...changes,
            });
            announceChanges(Object.keys(changes));
        }
        return { ok: true, summary };
    } catch (error) {
        console.error('The import failed, and nothing was changed:', error);
        return { ok: false, reason: isFullError(error) ? 'storage-full' : 'failed' };
    }
}

/** The last import, if there is still something of it to undo. */
export function lastImport(): ImportUndoRecord | null {
    const record = readUndoRecord(localStorage.getItem(IMPORT_UNDO_KEY));
    return record && Object.keys(planUndo(readEverything(), record)).length > 0 ? record : null;
}

/** Undoes the last import and keeps what was prayed, read or saved since. Returns false, with nothing changed, if it could not. */
export function undoLastImport(): boolean {
    const record = readUndoRecord(localStorage.getItem(IMPORT_UNDO_KEY));
    if (!record) return false;
    stopEverythingPlaying();
    // Extra safety. The copy is made now and saved in the background.
    takeSnapshot('before-restore').catch((error) => console.warn('No snapshot was saved before undoing the import:', error));
    try {
        const changes = planUndo(readEverything(), record);
        storeAll({ ...changes, [IMPORT_UNDO_KEY]: null });
        announceChanges(Object.keys(changes));
        return true;
    } catch (error) {
        console.error('The import could not be undone:', error);
        return false;
    }
}

/** The copy an older version of the app made before its last import. It says nothing about what was done since, so it is opened as a file. */
export function copyFromOlderVersion(): BackupData | null {
    const raw = localStorage.getItem(PRE_IMPORT_KEY);
    if (!raw) return null;
    try {
        const backup = BackupManager.parseBackup(raw);
        return backup.version === '1.0' ? backup : null;
    } catch {
        return null;
    }
}
