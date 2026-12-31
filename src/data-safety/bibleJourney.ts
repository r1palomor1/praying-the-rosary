/**
 * A Bible in a Year journey as one thing: its start date, and the days and
 * chapters read since. Two journeys with the same start date are the same
 * journey, also when they follow different plans: the days of one are then
 * changed into those of the other. Works on plain values, touches no storage.
 */
import { catchUpFrom } from '../bible/catchUpPlace';
import { hasChapter } from '../utils/bibleChapterId';
import { BIBLE_PLAN_KEY, inPlan, planOf, type BiblePlanId } from '../utils/biblePlans';
import { isDay, isFields } from './counts';
import { CATCH_UP_KEY, JOURNEY_ARCHIVE_KEY } from './keyRegistry';

export interface BibleJourney {
    /** Empty when the person never set one. */
    start_date: string;
    completed_days: number[];
    completed_chapters: Record<string, string[]>;
    /** Where unfinished chapters were left, by `day_chapter`. */
    chunk_progress?: Record<string, number>;
    /** Without it, the first plan. */
    plan?: BiblePlanId;
    /** After "Go on with today" in Catch up: the days before this one wait. It counts from the start date, in every plan. */
    from_day?: number;
}

/** A journey that is not the current one, as stored in `bible_journey_archive_v1`. */
export interface ArchivedJourney extends BibleJourney {
    archived_at: string;
}

export const JOURNEY_KEYS = {
    start: 'bible_start_date',
    days: 'bible_completed_days',
    chapters: 'bible_completed_chapters',
    chunks: 'bible_chapter_chunk_progress',
    plan: BIBLE_PLAN_KEY,
    catchUp: CATCH_UP_KEY,
} as const;

/** The copy the app makes when the Bible is reset. */
export const RESET_COPY_KEYS = {
    start: 'bible_backup_start_date',
    days: 'bible_backup_days',
    chapters: 'bible_backup_chapters',
    timestamp: 'bible_backup_timestamp',
    plan: 'bible_backup_plan',
} as const;

const parse = (raw: string | null | undefined): unknown => {
    if (!raw) return undefined;
    try {
        return JSON.parse(raw);
    } catch {
        return undefined;
    }
};

export function toDays(value: unknown): number[] {
    if (!Array.isArray(value)) return [];
    const days = value.map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 366);
    return [...new Set(days)].sort((a, b) => a - b);
}

export function toChapters(value: unknown): Record<string, string[]> {
    const chapters: Record<string, string[]> = {};
    if (!isFields(value)) return chapters;
    for (const [day, titles] of Object.entries(value)) {
        if (toDays([day]).length === 0 || !Array.isArray(titles)) continue;
        const names = titles.filter((title): title is string => typeof title === 'string');
        if (names.length > 0) chapters[day] = [...new Set(names)];
    }
    return chapters;
}

/** Makes a journey of loose values, leaving out what does not belong in one. */
export function toJourney(value: { start?: unknown; days?: unknown; chapters?: unknown; chunks?: unknown; plan?: unknown; catchUp?: unknown }): BibleJourney {
    const journey: BibleJourney = {
        start_date: isDay(value.start) ? value.start : '',
        completed_days: toDays(value.days),
        completed_chapters: toChapters(value.chapters),
    };
    if (isFields(value.chunks) && Object.keys(value.chunks).length > 0) journey.chunk_progress = value.chunks as Record<string, number>;
    if (planOf(value.plan) !== 'first') journey.plan = planOf(value.plan);
    const from = catchUpFrom(value.catchUp, journey.start_date);
    if (from) journey.from_day = from;
    return journey;
}

/** The same journey in another plan. */
export function changePlan(journey: BibleJourney, plan: BiblePlanId | undefined): BibleJourney {
    const { plan: before, ...changed } = inPlan(journey, planOf(journey.plan), planOf(plan));
    if (planOf(before) === planOf(plan)) return journey;
    return planOf(plan) === 'first' ? changed : { ...changed, plan };
}

type Stored = Record<string, string | null | undefined>;

/** The journey stored under the given keys. */
export function readJourney(stored: Stored, keys: { start: string; days: string; chapters: string; chunks?: string; plan: string; catchUp?: string } = JOURNEY_KEYS): BibleJourney {
    return toJourney({
        start: stored[keys.start],
        days: parse(stored[keys.days]),
        chapters: parse(stored[keys.chapters]),
        chunks: keys.chunks && parse(stored[keys.chunks]),
        plan: stored[keys.plan],
        catchUp: keys.catchUp && stored[keys.catchUp],
    });
}

/** What to store to make this the current journey. `null` means: remove the key. */
export function journeyWrites(journey: BibleJourney): Record<string, string | null> {
    return {
        [JOURNEY_KEYS.start]: journey.start_date || null,
        [JOURNEY_KEYS.days]: JSON.stringify(journey.completed_days),
        [JOURNEY_KEYS.chapters]: JSON.stringify(journey.completed_chapters),
        [JOURNEY_KEYS.chunks]: journey.chunk_progress ? JSON.stringify(journey.chunk_progress) : null,
        [JOURNEY_KEYS.plan]: journey.plan ?? null,
        [JOURNEY_KEYS.catchUp]: journey.start_date && journey.from_day ? JSON.stringify({ start_date: journey.start_date, from_day: journey.from_day }) : null,
    };
}

export const hasProgress = (journey: BibleJourney) =>
    journey.completed_days.length > 0 || Object.keys(journey.completed_chapters).length > 0;

/** In the plan of the first one, or of the only one where something was read. */
export function uniteJourneys(one: BibleJourney, other: BibleJourney): BibleJourney {
    const { plan, from_day } = hasProgress(one) || !hasProgress(other) ? one : other;
    const [first, second] = [changePlan(one, plan), changePlan(other, plan)];
    const chapters = { ...first.completed_chapters };
    for (const [day, titles] of Object.entries(second.completed_chapters)) {
        chapters[day] = [...new Set([...(chapters[day] ?? []), ...titles])];
    }
    const chunks = { ...second.chunk_progress, ...first.chunk_progress };
    return {
        start_date: first.start_date || second.start_date,
        completed_days: toDays([...first.completed_days, ...second.completed_days]),
        completed_chapters: chapters,
        ...(Object.keys(chunks).length > 0 && { chunk_progress: chunks }),
        ...(plan && { plan }),
        ...(from_day && { from_day }),
    };
}

/** Days and chapters of `journey` that are not in `other`. A chapter of a completed day counts as read. */
export function missingFrom(one: BibleJourney, other: BibleJourney): { days: number; chapters: number } {
    const journey = changePlan(one, other.plan);
    const days = journey.completed_days.filter((day) => !other.completed_days.includes(day));
    let chapters = 0;
    for (const [day, titles] of Object.entries(journey.completed_chapters)) {
        if (other.completed_days.includes(Number(day)) || days.includes(Number(day))) continue;
        chapters += titles.filter((title) => !hasChapter(other.completed_chapters[day], title)).length;
    }
    return { days: days.length, chapters };
}

/** Whether nothing of `journey` would be lost if only `other` was kept. */
export function isCoveredBy(journey: BibleJourney, other: BibleJourney): boolean {
    const missing = missingFrom(journey, other);
    return journey.start_date === other.start_date && missing.days === 0 && missing.chapters === 0;
}

/** Reads stored or imported past journeys, leaving out what is not a journey. */
export function toArchive(value: unknown): ArchivedJourney[] {
    if (!Array.isArray(value)) return [];
    return value.filter(isFields).map((item) => ({
        ...item,
        ...toJourney({ start: item.start_date, days: item.completed_days, chapters: item.completed_chapters, chunks: item.chunk_progress, plan: item.plan, catchUp: item }),
        archived_at: typeof item.archived_at === 'string' ? item.archived_at : '',
    })).filter(hasProgress);
}

export const readArchive = (stored: Stored) => toArchive(parse(stored[JOURNEY_ARCHIVE_KEY]));

/** Adds a journey to the past journeys. One with the same start date is combined, so none appears twice. */
export function addToArchive(archive: ArchivedJourney[], journey: BibleJourney, archivedAt: string): ArchivedJourney[] {
    if (!hasProgress(journey)) return archive;
    const same = archive.find((past) => past.start_date === journey.start_date);
    if (!same) return [...archive, { ...journey, archived_at: archivedAt }];
    if (isCoveredBy(journey, same)) return archive;
    return archive.map((past) => (past === same ? { ...past, ...uniteJourneys(past, journey) } : past));
}

/**
 * What to store to make `journey` the current one. The one it replaces goes to
 * the past journeys. With the same start date they are one journey, so nothing
 * is replaced and the days of both are kept. `null` means: remove the key.
 */
export function switchTo(stored: Stored, journey: BibleJourney, switchedAt: string): Record<string, string | null> {
    const current = readJourney(stored);
    const past = readArchive(stored);
    const known = past.find(({ start_date }) => start_date === journey.start_date);
    const others = past.filter((other) => other !== known);

    let next = known ? uniteJourneys(journey, known) : journey;
    const isSame = current.start_date === journey.start_date;
    if (isSame) next = uniteJourneys(current, next);
    const archive = isSame ? others : addToArchive(others, current, switchedAt);
    return { ...journeyWrites(next), [JOURNEY_ARCHIVE_KEY]: archive.length > 0 ? JSON.stringify(archive) : null };
}
