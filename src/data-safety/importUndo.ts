/**
 * Undoes an import, and only the import: whatever was prayed, read, saved or
 * changed since stays. A value nobody touched since gets its exact old text
 * back. Pure: works on the values it is given and touches no storage.
 */
import {
    addToArchive, changePlan, hasProgress, isCoveredBy, journeyWrites, missingFrom, readArchive, readJourney, toArchive, toChapters, toDays,
    JOURNEY_KEYS, RESET_COPY_KEYS, type BibleJourney,
} from './bibleJourney';
import { isFields } from './counts';
import { JOURNEY_ARCHIVE_KEY, UNREADABLE_MARK, findKeyEntry, type MergeRule } from './keyRegistry';
import { itemIdentity } from './listItems';
import { listOf, parseStored } from './mergeLists';

/** `null` means that there was no such key. */
type Values = Record<string, string | null>;

export interface ImportUndoRecord {
    version: 1;
    /** When the import was made, in milliseconds. */
    createdAt: number;
    before: Values;
    after: Values;
}

/** Keys that only make sense together, so all of them are noted when one of them changes. */
const JOURNEY_GROUP: string[] = [...Object.values(JOURNEY_KEYS), JOURNEY_ARCHIVE_KEY];
const RESET_COPY_GROUP: string[] = Object.values(RESET_COPY_KEYS);

export function makeUndoRecord(current: Record<string, string>, changes: Values, now: number): ImportUndoRecord {
    const changed = Object.keys(changes).filter((key) => !key.includes(UNREADABLE_MARK));
    for (const group of [JOURNEY_GROUP, RESET_COPY_GROUP]) {
        if (changed.some((key) => group.includes(key))) changed.push(...group.filter((key) => !changed.includes(key)));
    }
    const before: Values = {};
    const after: Values = {};
    for (const key of changed) {
        before[key] = current[key] ?? null;
        after[key] = key in changes ? changes[key] : before[key];
    }
    return { version: 1, createdAt: now, before, after };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The items from before the import, without those removed since and with those added since. */
function undoItems(before: unknown[], after: unknown[], now: unknown[], rule: MergeRule): unknown[] {
    const byId = (items: unknown[]) => new Map(items.map((item) => [itemIdentity(item, rule), item]));
    const [inAfter, inNow] = [byId(after), byId(now)];
    const kept = before.flatMap((item) => {
        const id = itemIdentity(item, rule);
        if (!inAfter.has(id)) return [item];
        if (!inNow.has(id)) return [];
        return [same(inNow.get(id), inAfter.get(id)) ? item : inNow.get(id)];
    });
    const keptIds = byId(kept);
    const added = now.filter((item) => !inAfter.has(itemIdentity(item, rule)) && !keptIds.has(itemIdentity(item, rule)));
    // Saved AI items are stored newest first, everything else oldest first.
    return rule === 'union-id' ? [...added, ...kept] : [...kept, ...added];
}

function undoFields(before: Record<string, unknown>, after: Record<string, unknown>, now: Record<string, unknown>): Record<string, unknown> {
    const result = { ...now };
    for (const field of Object.keys({ ...before, ...after })) {
        if (!same(now[field], after[field])) continue;
        if (field in before) result[field] = before[field];
        else delete result[field];
    }
    return result;
}

const sameContent = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((field) => field in b && same(a[field], b[field]));

function undoValue(key: string, before: string | null, after: string | null, now: string | null): string | null {
    if (now === after) return before;
    if (now === before) return now;
    const [then, imported, current] = [before, after, now].map((raw) => parseStored(raw ?? undefined));
    if (Array.isArray(current)) {
        const result = undoItems(listOf(then), listOf(imported), current, findKeyEntry(key)?.merge ?? 'none');
        return same(result, then) ? before : JSON.stringify(result);
    }
    if (isFields(current)) {
        const old = isFields(then) ? then : {};
        const result = undoFields(old, isFields(imported) ? imported : {}, current);
        return before !== null && sameContent(result, old) ? before : JSON.stringify(result);
    }
    // Plain text that was changed since: the later choice stands.
    return now;
}

// ─── Bible ─────────────────────────────────────────────────────────────────

/** The same journey went on after the import: only the days and chapters that came from the file are taken out. */
function undoDays(old: BibleJourney, imported: BibleJourney, now: BibleJourney): BibleJourney {
    // Days can only be compared in one plan: the one in which something was read since
    const [before, after] = [old, imported].map((journey) => changePlan(journey, now.plan));
    const chapters: Record<string, string[]> = {};
    for (const day of Object.keys({ ...before.completed_chapters, ...now.completed_chapters })) {
        const [then, imported, current] = [before, after, now].map((journey) => journey.completed_chapters[day] ?? []);
        chapters[day] = undoItems(then, imported, current, 'union-values') as string[];
    }
    const undone = {
        start_date: now.start_date === after.start_date ? before.start_date : now.start_date,
        completed_days: toDays(undoItems(before.completed_days, after.completed_days, now.completed_days, 'union-values')),
        completed_chapters: toChapters(chapters),
        ...(now.chunk_progress && { chunk_progress: now.chunk_progress }),
        ...(now.plan && { plan: now.plan }),
        // A choice in Catch up that was made since stays
        from_day: now.from_day === imported.from_day ? old.from_day : now.from_day,
    };
    // The import can have brought its plan with it. A plan that was chosen since stays.
    return changePlan(undone, now.plan === imported.plan ? old.plan : now.plan);
}

function undoBible(record: ImportUndoRecord, current: Values, now: number): Values {
    const pick = (values: Values, keys: string[]) => Object.fromEntries(keys.map((key) => [key, values[key] ?? null]));
    const result: Values = {};
    const archivedAt = new Date(now).toISOString();
    const has = (group: string[]) => group.some((key) => key in record.before);
    let toKeep: BibleJourney | undefined;

    if (has(RESET_COPY_GROUP)) {
        const untouched = same(pick(current, RESET_COPY_GROUP), pick(record.after, RESET_COPY_GROUP));
        // After a later reset the newer copy stays, and the one from before the import becomes a past journey.
        if (untouched) Object.assign(result, pick(record.before, RESET_COPY_GROUP));
        else if (!same(pick(record.before, RESET_COPY_GROUP), pick(record.after, RESET_COPY_GROUP))) toKeep = readJourney(record.before, RESET_COPY_KEYS);
    }

    if (has(JOURNEY_GROUP)) {
        if (!toKeep && same(pick(current, JOURNEY_GROUP), pick(record.after, JOURNEY_GROUP))) return { ...result, ...pick(record.before, JOURNEY_GROUP) };

        const [before, after, live] = [record.before, record.after, current].map((values) => readJourney(values));
        const [pastBefore, pastAfter, pastNow] = [record.before, record.after, current].map(readArchive);
        let past = toArchive(undoItems(pastBefore, pastAfter, pastNow, 'union-journeys'));
        const switched = before.start_date !== '' && after.start_date !== '' && before.start_date !== after.start_date;

        if (!switched) {
            Object.assign(result, undoJourneyTexts(record, undoDays(before, after, live)));
        } else if (live.start_date === before.start_date) {
            // The person already went back to it.
        } else {
            for (const key of Object.values(JOURNEY_KEYS)) result[key] = record.before[key] ?? null;
            const read = missingFrom(live, after);
            if (read.days + read.chapters > 0) past = addToArchive(past, live, archivedAt);
        }
        // The journey from the file leaves again, also when it was put aside since.
        if (switched) past = past.filter((journey) => !isCoveredBy(journey, after) || pastBefore.some((old) => old.start_date === journey.start_date));
        if (toKeep) past = addToArchive(past, toKeep, archivedAt);
        const isCurrent = (journey: BibleJourney) => isCoveredBy(journey, readJourney({ ...current, ...result }));
        past = past.filter((journey) => !isCurrent(journey));
        result[JOURNEY_ARCHIVE_KEY] = past.length === 0 ? null : same(past, pastBefore) ? record.before[JOURNEY_ARCHIVE_KEY] ?? null : JSON.stringify(past);
    } else if (toKeep && hasProgress(toKeep)) {
        result[JOURNEY_ARCHIVE_KEY] = JSON.stringify(addToArchive(readArchive(current), toKeep, archivedAt));
    }
    return result;
}

/** The old text where it says the same, so nothing is rewritten without need. */
function undoJourneyTexts(record: ImportUndoRecord, journey: BibleJourney): Values {
    const writes = journeyWrites(journey);
    delete writes[JOURNEY_KEYS.chunks];
    const old = readJourney(record.before);
    if (same(journey.completed_days, old.completed_days)) writes[JOURNEY_KEYS.days] = record.before[JOURNEY_KEYS.days] ?? null;
    if (same(journey.completed_chapters, old.completed_chapters)) writes[JOURNEY_KEYS.chapters] = record.before[JOURNEY_KEYS.chapters] ?? null;
    return writes;
}

// ─── All together ──────────────────────────────────────────────────────────

/** What to store to undo the import. Empty when there is nothing left to undo. */
export function planUndo(current: Record<string, string>, record: ImportUndoRecord, now = Date.now()): Values {
    const result = undoBible(record, current, now);
    for (const key of Object.keys(record.before)) {
        if (JOURNEY_GROUP.includes(key) || RESET_COPY_GROUP.includes(key)) continue;
        result[key] = undoValue(key, record.before[key], record.after[key], current[key] ?? null);
    }
    return Object.fromEntries(Object.entries(result).filter(([key, value]) => value !== (current[key] ?? null)));
}

export function readUndoRecord(raw: string | null): ImportUndoRecord | null {
    const record = parseStored(raw ?? undefined);
    return isFields(record) && record.version === 1 && isFields(record.before) && isFields(record.after) ? (record as unknown as ImportUndoRecord) : null;
}
