/** Combining or replacing one stored list, for every section of an import. Pure. */
import { isFields } from './counts';
import { UNREADABLE_MARK, findKeyEntry, type MergeRule } from './keyRegistry';
import { itemIdentity } from './listItems';
import type { SectionSummary } from './mergeBackup';

export interface Context {
    current: Record<string, string>;
    data: Record<string, unknown>;
    mode: 'merge' | 'replace';
    now: number;
}

/** What a section would store. `null` means: remove the key. */
export type Changes = Record<string, string | null>;

export interface SectionPlan {
    changes: Changes;
    counts: SectionSummary;
}

export const parseStored = (raw: string | undefined): unknown => {
    try {
        return raw ? JSON.parse(raw) : undefined;
    } catch {
        return undefined;
    }
};

export const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Dates as dates, then the rest of what makes the item unique, so the order never depends on who imports from whom. */
const byIdentity = (rule: MergeRule) => (a: unknown, b: unknown) => {
    const [first, second] = [itemIdentity(a, rule), itemIdentity(b, rule)];
    if (first === second) return 0;
    return first < second ? -1 : 1;
};

const dayOf = (item: unknown) => (isFields(item) ? String(item.date ?? item.start_date ?? '') : '');

/** In order of date only: what belongs to one day, or has no date, stays in the order it was in. */
const byDay = (a: unknown, b: unknown) => (dayOf(a) === dayOf(b) ? 0 : dayOf(a) < dayOf(b) ? -1 : 1);

const unique = (items: unknown[], rule: MergeRule) => {
    const found = new Map<string, unknown>();
    for (const item of items) if (!found.has(itemIdentity(item, rule))) found.set(itemIdentity(item, rule), item);
    return found;
};

/**
 * Every item of both lists, once. A field only the file has is added. Returns `device` itself when nothing changes.
 * When the file already contains all of the device, a day keeps the order it has in the file.
 */
function uniteLists(device: unknown[], file: unknown[], rule: MergeRule): unknown[] {
    const fromFile = unique(file, rule);
    let changed = false;
    const kept = device.map((item) => {
        const same = fromFile.get(itemIdentity(item, rule));
        fromFile.delete(itemIdentity(item, rule));
        if (!isFields(item) || !isFields(same) || Object.keys(same).every((field) => field in item)) return item;
        changed = true;
        return { ...same, ...item };
    });
    if (!changed && fromFile.size === 0) return device;
    if (fromFile.size === 0) return kept;

    const united = unique(kept, rule);
    const isAllInFile = kept.length + fromFile.size === file.length;
    if (isAllInFile) return file.map((item) => united.get(itemIdentity(item, rule)) ?? item).sort(byDay);
    return [...kept, ...fromFile.values()].sort(byIdentity(rule));
}

/** Combines or replaces one stored list. Returns the list after the import. */
export function planList(ctx: Context, changes: Changes, key: string, file: unknown[], rule: MergeRule, mode = ctx.mode): unknown[] {
    const device = listOf(parseStored(ctx.current[key]));
    if (file.length === 0) return device;
    const fromFile = [...unique(file, rule).values()];
    const after = mode === 'merge' ? uniteLists(device, fromFile, rule) : fromFile;
    if (after !== device) changes[key] = JSON.stringify(after);
    return after;
}

const LIST_RULES: MergeRule[] = ['union-date-mystery', 'union-date', 'union-bible-history', 'union-values', 'union-id', 'union-journeys'];

/** Whether a value is of the kind the app stores under this key. */
export function fitsKey(key: string, value: unknown): boolean {
    const entry = findKeyEntry(key);
    if (!entry || value === undefined) return false;
    if (entry.kind === 'text') return typeof value !== 'object';
    if (LIST_RULES.includes(entry.merge) || /_days$/.test(key)) return Array.isArray(value);
    return /_chapters$|_settings$/.test(key) ? isFields(value) : true;
}

/** Copies to store of text that cannot be read, before it is replaced. */
export function copiesOfUnreadable(current: Record<string, string>, replaced: string[], now: number): Record<string, string> {
    const copies: Record<string, string> = {};
    for (const key of replaced) {
        const raw = current[key];
        if (!raw || findKeyEntry(key)?.kind !== 'json' || fitsKey(key, parseStored(raw))) continue;
        const copied = Object.entries(current).some(([name, value]) => name.startsWith(key + UNREADABLE_MARK) && value === raw);
        if (!copied) copies[`${key}${UNREADABLE_MARK}${now}`] = raw;
    }
    return copies;
}
