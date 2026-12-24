import { backupKeys, findKeyEntry } from '../data-safety/keyRegistry';
import { countData, isFields, type DataCounts } from '../data-safety/counts';
import { localISODate } from './dates';

/** A backup file. Versions of the app before Phase 1.3 wrote 1.0; they also import 2.0. */
export interface BackupData {
    timestamp: string;
    version: string;
    deviceInfo?: string;
    /** Lists and objects as such, everything else as text. This never changes, so older versions can read it. */
    data: Record<string, unknown>;
    /** Since 2.0: what is in the file, in numbers. */
    counts?: DataCounts;
    /** Since 2.0: SHA-256 of `JSON.stringify(data)`. Missing where the browser cannot compute it. */
    checksum?: string;
    /** Since 2.0: stored text that could not be read, as it was. */
    unreadable?: Record<string, string>;
}

const VERSION = '2.0';
const READABLE_VERSIONS = ['1.0', VERSION];

export type BackupFileProblem = 'not-a-backup' | 'newer-version';

export class BackupFileError extends Error {
    readonly problem: BackupFileProblem;

    constructor(problem: BackupFileProblem) {
        super(`The backup file cannot be used: ${problem}`);
        this.problem = problem;
    }
}

const looksLikeJson = (raw: string) => raw.startsWith('{') || raw.startsWith('[');

async function checksumOf(data: Record<string, unknown>): Promise<string | undefined> {
    if (!globalThis.crypto?.subtle) return undefined;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
    return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Everything the key registry marks for backup, in the shapes every version of the app understands. */
function collectData(): Pick<BackupData, 'data' | 'unreadable' | 'counts'> {
    const data: Record<string, unknown> = {};
    const unreadable: Record<string, string> = {};
    const stored: Record<string, string> = {};

    for (const key of backupKeys()) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        stored[key] = raw;
        // Plain text stays text, also when a person's own words begin with a bracket.
        if (findKeyEntry(key)?.kind === 'text') {
            data[key] = raw;
            continue;
        }
        try {
            const value: unknown = JSON.parse(raw);
            data[key] = looksLikeJson(raw) ? value : raw;
        } catch {
            unreadable[key] = raw;
        }
    }
    return { data, counts: countData(stored), ...(Object.keys(unreadable).length > 0 && { unreadable }) };
}

function readText(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
    });
}

export class BackupManager {
    /** The text of a backup file with everything that is stored now. */
    static async exportData(): Promise<string> {
        const { data, counts, unreadable } = collectData();
        const checksum = await checksumOf(data);
        const backup: BackupData = {
            timestamp: new Date().toISOString(),
            version: VERSION,
            deviceInfo: navigator.userAgent,
            counts,
            ...(checksum && { checksum }),
            data,
            ...(unreadable && { unreadable }),
        };
        return JSON.stringify(backup, null, 2);
    }

    /** The copy that lets an older version of the app undo an import. */
    static preImportCopy(): string {
        const { data } = collectData();
        return JSON.stringify({ timestamp: new Date().toISOString(), version: VERSION, data } satisfies BackupData);
    }

    static downloadBackup(jsonString: string, filename: string = `holy_rosary_backup_${localISODate()}.json`) {
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    /** Reads a backup file. Rejects with a `BackupFileError` when it is something else. */
    static async parseBackupFile(file: Blob): Promise<BackupData> {
        return BackupManager.parseBackup(await readText(file));
    }

    static parseBackup(text: string): BackupData {
        let parsed: unknown;
        try {
            parsed = JSON.parse(text);
        } catch {
            throw new BackupFileError('not-a-backup');
        }
        if (!isFields(parsed) || !isFields(parsed.data) || typeof parsed.version !== 'string') throw new BackupFileError('not-a-backup');

        const keys = Object.keys(parsed.data);
        if (keys.length > 0 && !keys.some((key) => findKeyEntry(key)?.includeInBackup)) throw new BackupFileError('not-a-backup');
        if (!READABLE_VERSIONS.includes(parsed.version)) {
            throw new BackupFileError(parseFloat(parsed.version) > parseFloat(VERSION) ? 'newer-version' : 'not-a-backup');
        }
        return parsed as unknown as BackupData;
    }

    /** False when the file was changed or damaged after it was saved. True also when that cannot be known. */
    static async isIntact(backup: BackupData): Promise<boolean> {
        if (!backup.checksum) return true;
        const actual = await checksumOf(backup.data);
        return actual === undefined || actual === backup.checksum;
    }
}

/** The stored text for a value from a backup file: what the app itself would have stored. */
export const toStoredText = (value: unknown): string =>
    typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
