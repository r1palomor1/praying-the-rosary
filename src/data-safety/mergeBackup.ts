/**
 * Works out what importing a backup file would do. Pure: it reads the values it
 * is given and touches no storage, so the preview and the import use the same
 * code and can never disagree.
 *
 * In both modes a missing, empty or unusable value in the file never clears
 * something on the device.
 */
import type { ArchivedJourney } from './bibleJourney';
import { isDay, isExpired, isFields, isRosaryEntry, type Fields } from './counts';
import { HISTORY_QUARANTINE_KEY, INTENTIONS_KEY, findKeyEntry, type MergeRule } from './keyRegistry';
import { itemIdentity } from './listItems';
import { planBible } from './mergeBible';
import { copiesOfUnreadable, fitsKey, listOf, parseStored, planList, type Changes, type Context, type SectionPlan } from './mergeLists';
import { isIntention, mergeIntentions } from './mergeIntentions';
import { mergeSavedItems } from './mergeSavedItems';
import { mergeSettings } from './mergeSettings';

export const SECTIONS = ['rosary', 'sacred', 'bible', 'readings', 'ai', 'settings'] as const;
export type SectionId = (typeof SECTIONS)[number];
type StartDateSection = 'rosary' | 'sacred';

export interface ImportChoices {
    mode: 'merge' | 'replace';
    sections: readonly SectionId[];
    /** Which Bible journey becomes the current one, when they began on different days (Merge). */
    bible?: 'device' | 'backup';
    /** Start dates to take from the file although the device has its own (Merge). */
    startDatesFromFile?: readonly StartDateSection[];
}

/**
 * Numbers of one section: Rosaries, days of Sacred Prayers, Bible days, days
 * with readings, saved AI items, or settings that change.
 */
export interface SectionSummary {
    device: number;
    file: number;
    after: number;
    added: number;
    /** On the device now, but not after the import. */
    lost: number;
}

export interface JourneyInfo {
    startDate: string;
    days: number;
}

export interface ImportSummary {
    sections: Record<SectionId, SectionSummary>;
    /** The person's own intentions. They belong to the section `rosary`. */
    intentions: SectionSummary;
    /** Start dates that differ, and the one that would be used. */
    startDates: { section: StartDateSection; device: string; file: string; after: string }[];
    bible: {
        device: JourneyInfo;
        file: JourneyInfo;
        /** The journeys began on different days, so the person has to choose. */
        needsChoice: boolean;
        /** Single chapters, outside completed days, and finished journeys that Replace would remove. */
        lostChapters: number;
        lostFinished: number;
    };
    /** Keys in the file that this version does not know, or whose value cannot be used. They are left in the file. */
    unknown: string[];
    unusable: string[];
}

export interface ImportPlan {
    writes: Record<string, string>;
    removes: string[];
    /** Bible journeys that this import moves to Past journeys. */
    archive: ArchivedJourney[];
    summary: ImportSummary;
}

function compare(device: Set<unknown>, file: Set<unknown>, after: Set<unknown>): SectionSummary {
    return {
        device: device.size,
        file: file.size,
        after: after.size,
        added: [...after].filter((id) => !device.has(id)).length,
        lost: [...device].filter((id) => !after.has(id)).length,
    };
}

// ─── Rosary and Sacred Prayers ─────────────────────────────────────────────

function planHistory(ctx: Context, key: string, rule: MergeRule, isEntry: (item: unknown) => boolean): SectionPlan {
    const changes: Changes = {};
    const device = listOf(parseStored(ctx.current[key]));
    const file = listOf(ctx.data[key]).filter(isEntry);
    const after = planList(ctx, changes, key, file, rule);
    const ids = (items: unknown[]) => new Set(items.filter(isEntry).map((item) => itemIdentity(item, rule)));
    return { changes, counts: compare(ids(device), ids(file), ids(after)) };
}

function planIntentions(ctx: Context, changes: Changes): SectionSummary {
    const device = listOf(parseStored(ctx.current[INTENTIONS_KEY]));
    const { items, counts } = mergeIntentions(device, listOf(ctx.data[INTENTIONS_KEY]).filter(isIntention), ctx.mode);
    if (items !== device) changes[INTENTIONS_KEY] = JSON.stringify(items);
    return counts;
}

function planRosary(ctx: Context): SectionPlan {
    const plan = planHistory(ctx, 'rosary_prayer_history', 'union-date-mystery', isRosaryEntry);
    // An old bug put Sacred Prayers in the Rosary history. Such entries are set aside, as at every start of the app.
    const strays = listOf(ctx.data.rosary_prayer_history).filter((item) => isFields(item) && !isRosaryEntry(item));
    if (plan.changes.rosary_prayer_history && ctx.mode === 'replace') {
        strays.push(...listOf(parseStored(ctx.current.rosary_prayer_history)).filter((item) => isFields(item) && !isRosaryEntry(item)));
    }
    const setAside = [...listOf(ctx.data[HISTORY_QUARANTINE_KEY]).filter(isFields), ...strays];
    planList(ctx, plan.changes, HISTORY_QUARANTINE_KEY, setAside, 'union-date-mystery', 'merge');
    planLater(ctx, plan.changes, 'rosary_last_completed');
    return plan;
}

function planSacred(ctx: Context): SectionPlan {
    const plan = planHistory(ctx, 'sacred_prayer_history', 'union-date', (item) => isFields(item) && isDay(item.date));
    planLater(ctx, plan.changes, 'sacred_last_completed');
    return plan;
}

function planLater(ctx: Context, changes: Changes, key: string): void {
    const file = ctx.data[key];
    if (!isDay(file)) return;
    if (ctx.mode === 'replace' || !isDay(ctx.current[key]) || file > ctx.current[key]) changes[key] = file;
}

function planStartDate(ctx: Context, changes: Changes, section: StartDateSection, useFile: boolean): ImportSummary['startDates'] {
    const key = `${section}_start_date`;
    const file = ctx.data[key];
    const device = ctx.current[key];
    if (!isDay(file)) return [];
    const after = ctx.mode === 'replace' || useFile || !isDay(device) ? file : device;
    changes[key] = after;
    return isDay(device) && device !== file ? [{ section, device, file, after }] : [];
}

// ─── Daily Readings ────────────────────────────────────────────────────────

const COMPLETED = 'dailyReadings_completed_';
const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');

function planReadings(ctx: Context): SectionPlan {
    const changes: Changes = {};
    const dayKeys = (keys: string[]) => keys.filter((key) => key.startsWith(COMPLETED) && findKeyEntry(key)?.group === 'readings');
    const deviceKeys = dayKeys(Object.keys(ctx.current));
    const fileKeys = dayKeys(Object.keys(ctx.data)).filter((key) => isNames(ctx.data[key]));
    const lostDays = new Set<string>();
    const dayOf = (key: string) => key.slice(COMPLETED.length);

    const history = listOf(parseStored(ctx.current.dailyReadings_history)).filter(isDay);
    const fileHistory = listOf(ctx.data.dailyReadings_history).filter(isDay);
    const historyAfter = planList(ctx, changes, 'dailyReadings_history', fileHistory, 'union-values').filter(isDay);
    history.filter((day) => !historyAfter.includes(day)).forEach((day) => lostDays.add(day));

    const readBefore = deviceKeys.filter((key) => isNames(parseStored(ctx.current[key])));
    for (const key of fileKeys) {
        const after = planList(ctx, changes, key, ctx.data[key] as string[], 'union-values');
        if (listOf(parseStored(ctx.current[key])).some((name) => !after.includes(name))) lostDays.add(dayOf(key));
    }
    // Replace treats all days as one list, as it does the Rosary history. A file without any day removes nothing.
    const removed = ctx.mode === 'replace' && fileKeys.length > 0 ? readBefore.filter((key) => !fileKeys.includes(key)) : [];
    for (const key of removed) {
        changes[key] = null;
        lostDays.add(dayOf(key));
    }

    const device = new Set([...readBefore.map(dayOf), ...history]);
    const file = new Set([...fileKeys.map(dayOf), ...fileHistory]);
    const after = new Set([...[...readBefore.filter((key) => !removed.includes(key)), ...fileKeys].map(dayOf), ...historyAfter]);
    return { changes, counts: { ...compare(device, file, after), lost: lostDays.size } };
}

// ─── AI items ──────────────────────────────────────────────────────────────

function planSaved(ctx: Context): SectionPlan {
    const changes: Changes = {};
    const total: SectionSummary = { device: 0, file: 0, after: 0, added: 0, lost: 0 };
    for (const key of ['ai_saved_reflections', 'sermonAI_saved_sermons']) {
        const device = listOf(parseStored(ctx.current[key]));
        const file = listOf(ctx.data[key]).filter((item): item is Fields =>
            isFields(item) && ['string', 'number'].includes(typeof item.id) && typeof item.response === 'string' && !isExpired(item, ctx.now));
        const result = mergeSavedItems(device, file, ctx.mode, ctx.now);
        if (result.items !== device) changes[key] = JSON.stringify(result.items);
        for (const field of Object.keys(total) as (keyof SectionSummary)[]) total[field] += result.counts[field];
    }
    return { changes, counts: total };
}

// ─── All together ──────────────────────────────────────────────────────────

export function planImport(current: Record<string, string>, backup: { data: Record<string, unknown> }, choices: ImportChoices, now = Date.now()): ImportPlan {
    const ctx: Context = { current, data: backup.data, mode: choices.mode, now };
    const fromFile = (section: StartDateSection) => choices.startDatesFromFile?.includes(section) ?? false;

    const rosary = planRosary(ctx);
    const intentions = planIntentions(ctx, rosary.changes);
    const sacred = planSacred(ctx);
    const bible = planBible(ctx, choices.bible);
    const plans: Record<SectionId, SectionPlan> = {
        rosary, sacred, bible, readings: planReadings(ctx), ai: planSaved(ctx), settings: mergeSettings(current, backup.data, choices.mode),
    };
    const chosen = (section: SectionId) => choices.sections.includes(section);
    const startDates = [
        ...planStartDate(ctx, rosary.changes, 'rosary', fromFile('rosary')),
        ...planStartDate(ctx, sacred.changes, 'sacred', fromFile('sacred')),
    ].filter(({ section }) => chosen(section));

    const writes: Record<string, string> = {};
    const removes: string[] = [];
    const sections = {} as Record<SectionId, SectionSummary>;
    const ifChosen = (section: SectionId, counts: SectionSummary) => (chosen(section) ? counts : { ...counts, after: counts.device, added: 0, lost: 0 });
    for (const section of SECTIONS) {
        const { changes, counts } = plans[section];
        sections[section] = ifChosen(section, counts);
        if (!chosen(section)) continue;
        for (const [key, value] of Object.entries(changes)) {
            if (value === null && key in current) removes.push(key);
            if (value !== null && value !== current[key]) writes[key] = value;
        }
    }
    Object.assign(writes, copiesOfUnreadable(current, Object.keys(writes), now));

    const withBible = chosen('bible');
    return {
        writes,
        removes,
        archive: withBible ? bible.archive : [],
        summary: {
            sections,
            intentions: ifChosen('rosary', intentions),
            startDates,
            bible: withBible ? bible.summary : { ...bible.summary, needsChoice: false, lostChapters: 0, lostFinished: 0 },
            unknown: Object.keys(backup.data).filter((key) => !findKeyEntry(key)),
            unusable: Object.keys(backup.data).filter((key) =>
                findKeyEntry(key)?.includeInBackup && backup.data[key] !== null && backup.data[key] !== '' && !fitsKey(key, backup.data[key])),
        },
    };
}
