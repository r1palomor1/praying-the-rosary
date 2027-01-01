/**
 * Copies of the readings that were shown, for a day without internet. The texts belong to others, so a copy is kept for
 * 14 days and no longer. They are not the data of the person: they may be lost, and no backup has them.
 */
import type { Language } from '../types';

const DATABASE = 'rosary-readings';
const STORE = 'days';
const KEEP_MS = 14 * 86_400_000;

type Kind = 'readings' | 'reflection';

export interface SavedCopy<T> {
    value: T;
    /** Milliseconds since 1970. */
    savedAt: number;
}

const idOf = (kind: Kind, date: string, language: Language) => `${kind}|${date}|${language}`;
const isOld = ({ savedAt }: SavedCopy<unknown>) => Date.now() - savedAt > KEEP_MS;

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('The copies are in use by another version of the app'));
    });
}

/** Runs `work` in one transaction. What it gives back is the answer once all is done. */
async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await openDatabase();
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = database.transaction(STORE, mode);
            const request = work(transaction.objectStore(STORE));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error ?? new Error('The copy was not saved'));
        });
    } finally {
        database.close();
    }
}

/** The copy of a day, or null. Never fails. */
export async function getSaved<T>(kind: Kind, date: string, language: Language): Promise<SavedCopy<T> | null> {
    try {
        const copy = await withStore<SavedCopy<T> | undefined>('readonly', (store) => store.get(idOf(kind, date, language)));
        return copy && !isOld(copy) ? copy : null;
    } catch (error) {
        console.warn('[Readings] No copy could be read:', error);
        return null;
    }
}

/** Saves what is shown, and removes what is too old. Never fails. */
export async function saveCopy(kind: Kind, date: string, language: Language, value: unknown): Promise<void> {
    try {
        await withStore('readwrite', (store) => {
            const all = store.openCursor();
            all.onsuccess = () => {
                const cursor = all.result;
                if (!cursor) return;
                if (isOld(cursor.value)) cursor.delete();
                cursor.continue();
            };
            return store.put({ value, savedAt: Date.now() } satisfies SavedCopy<unknown>, idOf(kind, date, language));
        });
    } catch (error) {
        console.warn('[Readings] No copy could be saved:', error);
    }
}
