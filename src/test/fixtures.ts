import full from './fixtures/backup-v1-full.json';
import minimal from './fixtures/backup-v1-minimal.json';
import otherBibleStart from './fixtures/backup-v1-other-bible-start.json';
import heavyUser from './fixtures/storage-heavy-user.json';
import corrupt from './fixtures/storage-corrupt.json';
import type { BackupData } from '../utils/backupManager';

/** Backup files as the app exported them. All data in them is invented. */
export const backups = {
    full: full as BackupData,
    minimal: minimal as BackupData,
    otherBibleStart: otherBibleStart as unknown as BackupData,
};

/** Whole `localStorage` dumps: key to raw stored text. All data is invented. */
export const storageDumps = {
    heavyUser: heavyUser as Record<string, string>,
    corrupt: corrupt as Record<string, string>,
};

export function loadIntoStorage(dump: Record<string, string>): void {
    for (const [key, value] of Object.entries(dump)) localStorage.setItem(key, value);
}

export function readAllStorage(): Record<string, string> {
    return Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)!]));
}
