/** What would change between two moments, in numbers a person can check: for restoring a restore point. Pure. */
import { isDay, isExpired, isFields, isRosaryEntry } from './counts';
import { INTENTIONS_KEY } from './keyRegistry';
import { isIntention } from './mergeIntentions';
import { listOf, parseStored } from './mergeLists';

export const COMPARED = ['rosary', 'intentions', 'sacred', 'bible', 'readings', 'ai'] as const;
export type ComparedSection = (typeof COMPARED)[number];

export interface Difference {
    now: number;
    then: number;
    /** In what is stored now, but not in the restore point. */
    removed: number;
    /** In the restore point, but not in what is stored now. */
    broughtBack: number;
}

type Stored = Record<string, string>;

const READINGS_DAY = 'dailyReadings_completed_';

/** What makes each counted thing itself, such as one Rosary: its day and mystery. */
function itemsOf(stored: Stored, section: ComparedSection, now: number): Set<string> {
    const list = (key: string) => listOf(parseStored(stored[key]));
    if (section === 'rosary') return new Set(list('rosary_prayer_history').filter(isRosaryEntry).map(({ date, mysteryType }) => `${date}|${mysteryType}`));
    if (section === 'intentions') return new Set(list(INTENTIONS_KEY).filter(isIntention).map(({ id }) => id));
    if (section === 'sacred') return new Set(list('sacred_prayer_history').filter(isFields).filter(({ date }) => isDay(date)).map(({ date }) => `${date}`));
    if (section === 'bible') return new Set(list('bible_completed_days').map((day) => `${stored.bible_start_date}|${day}`));
    if (section === 'readings') return new Set(Object.keys(stored).filter((key) => key.startsWith(READINGS_DAY) && list(key).length > 0));
    return new Set(['ai_saved_reflections', 'sermonAI_saved_sermons'].flatMap((key) =>
        list(key).filter(isFields).filter((item) => !isExpired(item, now)).map((item) => `${key}|${item.id}`)));
}

const countMissing = (from: Set<string>, other: Set<string>) => [...from].filter((item) => !other.has(item)).length;

export function compareData(stored: Stored, then: Stored, now = Date.now()): Record<ComparedSection, Difference> {
    const compare = (section: ComparedSection): Difference => {
        const [before, after] = [itemsOf(stored, section, now), itemsOf(then, section, now)];
        return { now: before.size, then: after.size, removed: countMissing(before, after), broughtBack: countMissing(after, before) };
    };
    return Object.fromEntries(COMPARED.map((section) => [section, compare(section)])) as Record<ComparedSection, Difference>;
}
