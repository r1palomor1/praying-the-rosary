/**
 * The plans of Bible in a Year. Progress is saved by the number of the day, so it only means something together with its
 * plan. What was read in one plan counts in the other: `inPlan` compares the chapters and verses, not the numbers.
 */
import firstPlan from '../data/bibleInYearPlan.json';
import gospelPlan from '../data/biblePlanGospel2027.json';
import type { Language } from '../types';
import { titleOf } from './biblePassage';
import { chapterId } from './bibleChapterId';
import { parseCitation } from './bibleRefs';

export interface BibleDay {
    day: number;
    period: string;
    first_reading: string;
    second_reading: string | null;
    psalm_proverbs: string;
    gospel?: string;
}

/** Saved under `bible_plan`. The first plan is saved as nothing at all, as before there was a choice. */
export const BIBLE_PLANS = ['first', 'gospel-2027'] as const;
export type BiblePlanId = (typeof BIBLE_PLANS)[number];
export const BIBLE_PLAN_KEY = 'bible_plan';

const DAYS: Record<BiblePlanId, readonly BibleDay[]> = { first: firstPlan, 'gospel-2027': gospelPlan };
/** The plan is made for the feasts of a year that begins on this day. */
export const START_OF_PLAN: Partial<Record<BiblePlanId, string>> = { 'gospel-2027': '2027-01-01' };

export const planOf = (saved: unknown): BiblePlanId => BIBLE_PLANS.find((id) => id === saved) ?? 'first';
export const currentPlan = (): BiblePlanId => planOf(localStorage.getItem(BIBLE_PLAN_KEY));
export const dayOfPlan = (plan: BiblePlanId, day: number): BibleDay => DAYS[plan][day - 1];
/** In the order in which they are read. The Gospel comes last, as at Mass. */
export const citationsOf = ({ first_reading, second_reading, psalm_proverbs, gospel }: BibleDay): string[] =>
    [first_reading, second_reading, psalm_proverbs, gospel].filter((citation): citation is string => !!citation);

const PERIODS_ES: Record<string, string> = {
    'Early World': 'El Mundo Antiguo',
    'Patriarchs': 'Los Patriarcas',
    'Egypt and Exodus': 'Egipto y el Éxodo',
    'Desert Wanderings': 'Las Peregrinaciones por el Desierto',
    'Conquest and Judges': 'La Conquista y los Jueces',
    'Royal Kingdom': 'El Reino Real',
    'Divided Kingdom': 'El Reino Dividido',
    'Exile': 'El Exilio',
    'Return': 'El Retorno',
    'Maccabean Revolt': 'La Revuelta Macabea',
    'Messianic Checkpoint': 'Control Mesiánico',
    'Messianic Fulfillment': 'El Cumplimiento Mesiánico',
    'The Church': 'La Iglesia',
    'Holy Week': 'Semana Santa',
    'Advent': 'Adviento',
    'Christmas': 'Navidad',
};
export const periodName = (period: string, language: Language): string => (language === 'es' ? PERIODS_ES[period] ?? period : period);

// ─── From one plan to another ──────────────────────────────────────────────

interface Read {
    completed_days: number[];
    /** By day, the names of the chapters. A name that the day does not ask for does no harm, and is kept. */
    completed_chapters: Record<string, string[]>;
}

const titles = new Map<BiblePlanId, string[][]>();
/** The names of the chapters of every day, in English. */
function titlesOf(plan: BiblePlanId): string[][] {
    const known = titles.get(plan);
    if (known) return known;
    const all = DAYS[plan].map((day) => citationsOf(day).flatMap(parseCitation).map((ref) => titleOf(ref, 'en')));
    titles.set(plan, all);
    return all;
}

/** "MRK 1:1-24" is verses 1 to 24 of "MRK 1"; without verses it is all of them. */
function placeOf(title: string): { chapter: string; first: number; last: number } {
    const [chapter, verses] = chapterId(title).split(':');
    const [first, last] = verses?.split('-').map(Number) ?? [1, Infinity];
    return { chapter, first, last: last ?? first };
}

let endings: Map<string, number> | undefined;
/** The last verse of a chapter that is divided in one of the plans. */
function endOf(chapter: string): number {
    if (!endings) {
        endings = new Map();
        for (const title of BIBLE_PLANS.flatMap(titlesOf).flat()) {
            const place = placeOf(title);
            if (place.last < Infinity) endings.set(place.chapter, Math.max(endings.get(place.chapter) ?? 0, place.last));
        }
    }
    return endings.get(chapter) ?? Infinity;
}

/** The same reading in another plan. A chapter counts there when every verse of it was read. */
export function inPlan<T extends Read>(journey: T, from: BiblePlanId, to: BiblePlanId): T {
    if (from === to) return journey;
    // What was read, each under the day where it was read
    const read: Record<string, string[]> = { ...journey.completed_chapters };
    for (const day of journey.completed_days) {
        const known = new Set((read[day] ?? []).map(chapterId));
        const names = (titlesOf(from)[day - 1] ?? []).filter((title) => !known.has(chapterId(title)));
        if (names.length > 0) read[day] = [...(read[day] ?? []), ...names];
    }
    const places = new Map<string, { first: number; last: number }[]>();
    for (const title of Object.values(read).flat()) {
        const { chapter, first, last } = placeOf(title);
        places.set(chapter, [...(places.get(chapter) ?? []), { first, last }]);
    }
    for (const list of places.values()) list.sort((a, b) => a.first - b.first);
    const wasRead = (title: string) => {
        const { chapter, first, last } = placeOf(title);
        const end = Math.min(last, endOf(chapter));
        let next = first;
        for (const place of places.get(chapter) ?? []) if (place.first <= next) next = Math.max(next, place.last + 1);
        return next > end || next === Infinity;
    };

    const completed: number[] = [];
    // The names stay where they are, so that the way back finds all of them again
    const chapters = { ...read };
    const alreadyCounted = new Set<string>();
    titlesOf(to).forEach((names, index) => {
        const day = index + 1;
        const known = new Set((read[day] ?? []).map(chapterId));
        // A psalm that comes twice in a year counts in its first place, and where it was read
        const here = names.filter((title) => wasRead(title) && (known.has(chapterId(title)) || !alreadyCounted.has(chapterId(title))));
        for (const title of here) alreadyCounted.add(chapterId(title));
        if (here.length === names.length) completed.push(day);
        const added = here.filter((title) => !known.has(chapterId(title)));
        if (added.length > 0) chapters[day] = [...(chapters[day] ?? []), ...added];
    });
    return { ...journey, completed_days: completed, completed_chapters: chapters };
}
