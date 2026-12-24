/** Saves a backup outside the app: through the share sheet on a phone, as a download on a computer. */
import { notifyDataChanged } from '../data-safety/dataEvents';
import { LAST_EXPORT_KEY } from '../data-safety/keyRegistry';
import { writeText } from '../data-safety/safeStorage';
import { BackupManager } from '../utils/backupManager';
import { localISODate } from '../utils/dates';

export type ExportResult = 'shared' | 'saved' | 'cancelled' | 'failed';

/** Chrome on Android refuses to share `.json`, although it says it can. Import reads `.txt` too. */
const shareable = (text: string) => new File([text], `holy_rosary_backup_${localISODate()}.txt`, { type: 'text/plain' });

/** An iPad says it is a Mac, but a Mac has no touch screen. */
const isPhoneOrTablet = () =>
    /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Computers can share too, but there a download is what people expect. */
export function canShareBackup(): boolean {
    try {
        return isPhoneOrTablet() && typeof navigator.share === 'function' && navigator.canShare?.({ files: [shareable('{}')] }) === true;
    } catch {
        return false;
    }
}

function rememberExport(): void {
    writeText(LAST_EXPORT_KEY, new Date().toISOString());
    notifyDataChanged(['safety']);
}

/** Downloads the backup as a `.json` file. */
export async function saveBackupFile(): Promise<ExportResult> {
    try {
        BackupManager.downloadBackup(await BackupManager.exportData());
        rememberExport();
        return 'saved';
    } catch (error) {
        console.error('The backup could not be saved:', error);
        return 'failed';
    }
}

/** Opens the share sheet on a phone. Closing it is not an export. Downloads the file where sharing does not work. */
export async function exportBackup(): Promise<ExportResult> {
    if (!canShareBackup()) return saveBackupFile();
    try {
        await navigator.share({ files: [shareable(await BackupManager.exportData())] });
        rememberExport();
        return 'shared';
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
        console.warn('Sharing did not work, so the backup is downloaded:', error);
        return saveBackupFile();
    }
}
