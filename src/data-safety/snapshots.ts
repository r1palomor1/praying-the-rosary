/**
 * Automatic snapshots of everything the app has stored ("Time Machine").
 *
 * They live in IndexedDB, not in `localStorage`, because `localStorage` is small
 * and is the thing being protected. Nothing here may ever stop the app from
 * opening: callers at start-up go through `scheduleStartupSnapshots`.
 */
import { getVersionInfo } from '../utils/version';
import { countData, type DataCounts } from './counts';
import { findKeyEntry } from './keyRegistry';
import { readEverything, storeAll } from './storeAll';

export type SnapshotReason = 'daily' | 'before-update' | 'before-import' | 'before-reset' | 'before-restore' | 'manual';

export interface SnapshotInfo {
    /** Counts up, so a higher id is always a later snapshot, even if the clock was changed. */
    id: number;
    /** Milliseconds since 1970. */
    createdAt: number;
    reason: SnapshotReason;
    appVersion: string;
}

export interface Snapshot extends SnapshotInfo {
    /** The raw text of every key in `localStorage`, including keys this version does not know. */
    entries: Record<string, string>;
}

/** A snapshot as the person sees it in Settings. */
export interface RestorePoint extends SnapshotInfo {
    counts: DataCounts;
}

const DATABASE = 'rosary-safety';
const STORE = 'snapshots';
/** Lets the list be read without loading the stored data itself. */
const INFO_INDEX = 'info';

const KEEP_DAILY = 7;
const KEEP_PER_OTHER_REASON = 3;
const JUST_NOW_MS = 10 * 60 * 1000;
const KEEP_MONTHS = 6;

/** The version is not known in development, or when the version file cannot be loaded. */
const UNKNOWN_VERSION = 'unknown';

// ─── IndexedDB ─────────────────────────────────────────────────────────────

const result = <T>(request: IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
            store.createIndex(INFO_INDEX, ['reason', 'createdAt', 'appVersion']);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('The snapshot database is in use by an older version of the app'));
    });
}

/** Runs `work` in one transaction and waits until the result is really saved. */
async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction(STORE, mode);
        const saved = new Promise<void>((resolve, reject) => {
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error ?? new Error('The snapshot was not saved'));
        });
        const [value] = await Promise.all([work(transaction.objectStore(STORE)), saved]);
        return value;
    } finally {
        database.close();
    }
}

/** Every snapshot without its data, newest first. */
function readInfo(store: IDBObjectStore): Promise<SnapshotInfo[]> {
    return new Promise((resolve, reject) => {
        const list: SnapshotInfo[] = [];
        const request = store.index(INFO_INDEX).openKeyCursor();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
                resolve(list.sort((a, b) => b.id - a.id));
                return;
            }
            const [reason, createdAt, appVersion] = cursor.key as [SnapshotReason, number, string];
            list.push({ id: cursor.primaryKey as number, reason, createdAt, appVersion });
            cursor.continue();
        };
    });
}

// ─── Rules ─────────────────────────────────────────────────────────────────

const localDay = (time: number) => {
    const date = new Date(time);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};
const localMonth = (time: number) => {
    const date = new Date(time);
    return `${date.getFullYear()}-${date.getMonth()}`;
};

/**
 * The snapshots to delete: all except the latest 7 daily ones, the latest 3 of
 * each other reason, and the first one of each of the last 6 months.
 */
export function snapshotsToDelete(all: SnapshotInfo[]): number[] {
    const newestFirst = [...all].sort((a, b) => b.id - a.id);
    const keep = new Set<number>();

    const countByReason = new Map<SnapshotReason, number>();
    const firstOfMonth = new Map<string, number>();
    for (const { id, reason, createdAt } of newestFirst) {
        const count = (countByReason.get(reason) ?? 0) + 1;
        countByReason.set(reason, count);
        if (count <= (reason === 'daily' ? KEEP_DAILY : KEEP_PER_OTHER_REASON)) keep.add(id);
        // Later loops are older, so the last one written is the first of its month.
        firstOfMonth.set(localMonth(createdAt), id);
    }
    [...firstOfMonth.values()].slice(0, KEEP_MONTHS).forEach((id) => keep.add(id));

    return newestFirst.filter(({ id }) => !keep.has(id)).map(({ id }) => id);
}

/** Which snapshots an app start needs, given the ones that exist (newest first). */
export function snapshotsDueAtStart(existing: SnapshotInfo[], appVersion: string, now: number): SnapshotReason[] {
    const due: SnapshotReason[] = [];
    const lastVersion = existing.find((info) => info.appVersion !== UNKNOWN_VERSION)?.appVersion;
    // An update started from inside the app has saved its own copy a moment ago.
    const justSaved = existing.some(({ reason, createdAt }) => reason === 'before-update' && now - createdAt < JUST_NOW_MS);
    if (lastVersion !== undefined && appVersion !== UNKNOWN_VERSION && lastVersion !== appVersion && !justSaved) due.push('before-update');

    const lastDaily = existing.find((info) => info.reason === 'daily');
    if (!lastDaily || localDay(lastDaily.createdAt) !== localDay(now)) due.push('daily');
    return due;
}

// ─── Taking snapshots ──────────────────────────────────────────────────────

async function getAppVersion(): Promise<string> {
    const tooSlow = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
    const version = await Promise.race([getVersionInfo(), tooSlow]);
    return version?.environment === 'production' ? version.hash : UNKNOWN_VERSION;
}

async function addAndPrune(store: IDBObjectStore, snapshot: Omit<Snapshot, 'id'>, neverDelete?: number): Promise<number> {
    const id = (await result(store.add(snapshot))) as number;
    for (const old of snapshotsToDelete(await readInfo(store))) {
        if (old !== neverDelete) store.delete(old);
    }
    return id;
}

/**
 * Saves a copy of everything in `localStorage` and returns its id.
 * The copy is made at the moment of the call, before anything is awaited, so
 * the caller may change `localStorage` afterwards. Rejects if it was not saved.
 */
export async function takeSnapshot(reason: SnapshotReason, neverDelete?: number): Promise<number> {
    const entries = readEverything();
    const createdAt = Date.now();
    const appVersion = await getAppVersion();
    return withStore('readwrite', (store) => addAndPrune(store, { createdAt, reason, appVersion, entries }, neverDelete));
}

/** Takes the snapshots that are due: one a day, and one when the app version changed. */
export async function takeStartupSnapshots(): Promise<SnapshotReason[]> {
    const appVersion = await getAppVersion();
    return withStore('readwrite', async (store) => {
        // Deciding and saving share one transaction, so two open tabs cannot both save.
        const createdAt = Date.now();
        const due = snapshotsDueAtStart(await readInfo(store), appVersion, createdAt);
        const entries = readEverything();
        for (const reason of due) await addAndPrune(store, { createdAt, reason, appVersion, entries });
        return due;
    });
}

/** Asks the browser to keep this app's data when the phone runs low on space. */
async function askToKeepData(): Promise<void> {
    if (await navigator.storage?.persisted?.()) return;
    await navigator.storage?.persist?.();
}

/** Call once at start-up. Waits until the browser is idle and never throws. */
export function scheduleStartupSnapshots(): void {
    const run = async () => {
        try {
            const taken = await takeStartupSnapshots();
            if (taken.includes('daily')) await askToKeepData();
        } catch (error) {
            console.warn('Automatic snapshot skipped:', error);
        }
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 });
    else setTimeout(run, 1000);
}

// ─── Reading and restoring ─────────────────────────────────────────────────

/** Every snapshot without its data, newest first. */
export function listSnapshots(): Promise<SnapshotInfo[]> {
    return withStore('readonly', readInfo);
}

/** Every snapshot with how much is in it, newest first. Reads them one at a time, because together they can be large. */
export function listRestorePoints(): Promise<RestorePoint[]> {
    return withStore(
        'readonly',
        (store) =>
            new Promise((resolve, reject) => {
                const list: RestorePoint[] = [];
                const request = store.openCursor(null, 'prev');
                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                    const cursor = request.result;
                    if (!cursor) return resolve(list);
                    const { entries, ...info } = cursor.value as Snapshot;
                    list.push({ ...info, counts: countData(entries, info.createdAt) });
                    cursor.continue();
                };
            }),
    );
}

/** The newest snapshot that passes `test`, or `undefined`. */
export function findNewestSnapshot(test: (snapshot: Snapshot) => boolean): Promise<Snapshot | undefined> {
    return withStore(
        'readonly',
        (store) =>
            new Promise((resolve, reject) => {
                const request = store.openCursor(null, 'prev');
                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                    const cursor = request.result;
                    if (!cursor || test(cursor.value)) resolve(cursor?.value);
                    else cursor.continue();
                };
            }),
    );
}

/** One snapshot with its data, or `undefined` when it no longer exists. */
export function readSnapshot(id: number): Promise<Snapshot | undefined> {
    return withStore('readonly', (store) => result<Snapshot | undefined>(store.get(id)));
}

/** What restoring a snapshot changes. `null` means: remove the key. */
export function restoreChanges(current: Record<string, string>, entries: Record<string, string>): Record<string, string | null> {
    const isSafetyCopy = (key: string) => findKeyEntry(key)?.group === 'safety';
    const changes: Record<string, string | null> = {};
    for (const key of Object.keys(current)) {
        if (!(key in entries) && findKeyEntry(key) && !isSafetyCopy(key)) changes[key] = null;
    }
    for (const [key, value] of Object.entries(entries)) {
        if (current[key] !== value && !(key in current && isSafetyCopy(key))) changes[key] = value;
    }
    return changes;
}

/**
 * Makes `localStorage` match a snapshot again, and returns the id of the
 * snapshot taken just before, which undoes the restore.
 *
 * - Known keys that were not in the snapshot are removed.
 * - Keys this version does not know are never removed.
 * - Safety copies already on the device stay as they are, so a restore can
 *   never destroy the last copy of something.
 */
export async function restoreSnapshot(id: number): Promise<number> {
    const snapshot = await readSnapshot(id);
    if (!snapshot) throw new Error(`There is no snapshot ${id}`);

    const undoId = await takeSnapshot('before-restore', id);
    storeAll(restoreChanges(readEverything(), snapshot.entries));
    return undoId;
}
