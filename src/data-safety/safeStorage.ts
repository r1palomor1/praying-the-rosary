/**
 * Safe reading and writing of `localStorage`.
 *
 * The problem this solves: when stored text could not be parsed, the app used an
 * empty list instead, and the next finished prayer then replaced the whole
 * history with one entry. Here, text that cannot be read is always copied first,
 * and the last good version is brought back from a snapshot.
 */
import { UNREADABLE_MARK, findKeyEntry, type MergeRule } from './keyRegistry';
import { findNewestSnapshot } from './snapshots';

/** Sent on `window` when the phone's storage for this app is full. */
export const STORAGE_FULL_EVENT = 'rosary:storage-full';

/** Keys whose stored text could not be read since the app was opened. */
const damagedKeys = new Set<string>();
let lastFullWarning = Number.NEGATIVE_INFINITY;

const isFullError = (error: unknown) =>
    error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');

/** At most one warning a minute: progress is saved at every bead. */
function warnStorageFull(): void {
    if (Date.now() - lastFullWarning < 60_000) return;
    lastFullWarning = Date.now();
    window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
}

/** Parses stored text. `undefined` means it cannot be read, or is not a list where a list is expected. */
function parseStored(raw: string, expectList: boolean): unknown {
    try {
        const value: unknown = JSON.parse(raw);
        return expectList && !Array.isArray(value) ? undefined : value;
    } catch {
        return undefined;
    }
}

export function isDamaged(key: string): boolean {
    return damagedKeys.has(key);
}

/** Stores plain text. Returns false, and warns the person when storage is full, if it was not saved. */
export function writeText(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (error) {
        console.error(`Could not save ${key}:`, error);
        if (isFullError(error)) warnStorageFull();
        return false;
    }
}

/**
 * Keeps a copy of text that cannot be read, once, and starts looking for a good
 * version in the snapshots. Returns false when the copy could not be saved.
 */
function protectDamaged(key: string, raw: string, expectList: boolean): boolean {
    const copies = Object.keys(localStorage).filter((name) => name.startsWith(key + UNREADABLE_MARK));
    const alreadyCopied = copies.some((name) => localStorage.getItem(name) === raw);
    const copied = alreadyCopied || writeText(`${key}${UNREADABLE_MARK}${Date.now()}`, raw);

    if (!damagedKeys.has(key)) {
        damagedKeys.add(key);
        console.error(`The saved data in ${key} could not be read. A copy was ${copied ? 'kept' : 'NOT kept'}.`);
        void recoverFromSnapshot(key, expectList);
    }
    return copied;
}

/** Reads JSON. When the text cannot be read, a copy is kept and `fallback` is returned. Never throws. */
export function readJson<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const expectList = Array.isArray(fallback);
        const value = parseStored(raw, expectList);
        if (value !== undefined) return value as T;
        protectDamaged(key, raw, expectList);
    } catch (error) {
        console.error(`Could not read ${key}:`, error);
    }
    return fallback;
}

/**
 * Stores JSON. Returns false if it was not saved. Never throws.
 * Text that cannot be read is never overwritten before a copy of it is safe.
 */
export function writeJson(key: string, value: unknown): boolean {
    try {
        const raw = localStorage.getItem(key);
        const expectList = Array.isArray(value);
        if (raw && parseStored(raw, expectList) === undefined && !protectDamaged(key, raw, expectList)) return false;
    } catch (error) {
        console.error(`Could not save ${key}:`, error);
        return false;
    }
    return writeText(key, JSON.stringify(value));
}

// ─── Recovery ──────────────────────────────────────────────────────────────

type Item = Record<string, unknown> | null;

/** What makes two list items the same item. */
function identity(item: unknown, rule: MergeRule): string {
    const fields = item as Item;
    if (rule === 'union-date-mystery') return `${fields?.date}|${fields?.mysteryType}`;
    if (rule === 'union-date') return `${fields?.date}`;
    if (rule === 'union-id') return `${fields?.id}`;
    return JSON.stringify(item);
}

/** Every item of both lists, once. Saved AI items are stored newest first, histories oldest first. */
function mergeLists(saved: unknown[], current: unknown[], rule: MergeRule): unknown[] {
    const all = rule === 'union-id' ? [...current, ...saved] : [...saved, ...current];
    const unique = new Map<string, unknown>();
    for (const item of all) {
        const id = identity(item, rule);
        if (!unique.has(id)) unique.set(id, item);
    }
    return [...unique.values()];
}

/**
 * Brings a damaged key back from the newest snapshot in which it can be read,
 * and adds whatever was saved since. Snapshots load with a short delay, so the
 * prayer just finished is saved first and joined here.
 */
async function recoverFromSnapshot(key: string, expectList: boolean): Promise<void> {
    const entry = findKeyEntry(key);
    // Work in progress is not worth bringing back: it would be from another day.
    if (!entry?.includeInBackup) return;

    try {
        const readable = (raw: string | undefined | null) => (raw ? parseStored(raw, expectList) : undefined);
        const snapshot = await findNewestSnapshot(({ entries }) => readable(entries[key]) !== undefined);
        if (!snapshot) return;

        // Nothing is awaited from here on, so no other save can come in between.
        const saved = readable(snapshot.entries[key]);
        const current = readable(localStorage.getItem(key));
        if (current === undefined) {
            writeText(key, snapshot.entries[key]);
        } else if (Array.isArray(saved) && Array.isArray(current)) {
            writeJson(key, mergeLists(saved, current, entry.merge));
        }
    } catch (error) {
        console.warn(`${key} could not be recovered from a snapshot:`, error);
    }
}
