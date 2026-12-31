/** The plans of Bible in a Year, and what was read when the plan is changed. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIBLE_BOOKS } from './bibleBooks';
import { hasChapter } from './bibleChapterId';
import { paragraphsOf, plainText, titleOf, type BibleBookText } from './biblePassage';
import { PLAN_DAYS } from './biblePlanDay';
import { BIBLE_PLANS, citationsOf, dayOfPlan, inPlan, periodName, planOf, type BiblePlanId } from './biblePlans';
import { parseCitation } from './bibleRefs';

const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const books = { en: new Map<string, BibleBookText>(), es: new Map<string, BibleBookText>() };
for (const language of ['en', 'es'] as const) for (const { id } of BIBLE_BOOKS) books[language].set(id, JSON.parse(readFileSync(`public/bible/v1/${language}/${id}.json`, 'utf8')));
const refsOf = (plan: BiblePlanId, day: number) => citationsOf(dayOfPlan(plan, day)).flatMap((citation) => {
    const refs = parseCitation(citation);
    expect(refs, `${plan} ${day} ${citation}`).not.toEqual([]);
    return refs;
});
const namesOf = (plan: BiblePlanId, day: number) => refsOf(plan, day).map((ref) => titleOf(ref, 'en'));

describe('A Gospel every day, 2027', () => {
    const plan = 'gospel-2027';

    it('has 365 days, and the first nine are those of the first plan', () => {
        expect(upTo(PLAN_DAYS).map((day) => dayOfPlan(plan, day).day)).toEqual(upTo(PLAN_DAYS));
        for (const day of upTo(9)) expect(dayOfPlan(plan, day)).toEqual(dayOfPlan('first', day));
    });

    it('a Gospel on every day from the Baptism of the Lord', () => {
        for (const day of upTo(PLAN_DAYS).slice(9)) expect(dayOfPlan(plan, day).gospel, `${day}`).toMatch(/^(Matthew|Mark|Luke|John) \d/);
    });

    it('every passage has its text in both languages', () => {
        for (const day of upTo(PLAN_DAYS)) for (const ref of refsOf(plan, day)) for (const language of ['en', 'es'] as const) {
            expect(plainText(paragraphsOf(books[language].get(ref.book)!, ref)), `${day} ${titleOf(ref, 'en')} ${language}`).not.toBe('');
        }
    });

    it('reads every verse of the Bible, and only John 1:1-18 and Jonah 2 twice', () => {
        const times = new Map<string, number>();
        for (const day of upTo(PLAN_DAYS)) for (const ref of refsOf(plan, day)) {
            for (const { verses } of paragraphsOf(books.en.get(ref.book)!, ref)) for (const { v } of verses) if (v) {
                const name = `${ref.book} ${ref.chapter}:${v}`;
                times.set(name, (times.get(name) ?? 0) + 1);
            }
        }
        const missing: string[] = [];
        const twice = new Set<string>();
        for (const [id, { chapters }] of books.en) for (const { n, paragraphs } of chapters) for (const { kind, verses } of paragraphs) for (const { v } of verses) {
            if (!v || kind === 'heading') continue;
            const count = times.get(`${id} ${n}:${v}`) ?? 0;
            if (count === 0) missing.push(`${id} ${n}:${v}`);
            if (count > 1) twice.add(`${id} ${n}`);
        }
        expect(missing).toEqual([]);
        expect([...twice].sort()).toEqual(['JHN 1', 'JON 2']);
    });

    it('goes with the feasts of 2027', () => {
        const on = (date: string) => dayOfPlan(plan, Math.round((Date.parse(date) - Date.parse('2027-01-01')) / 864e5) + 1);
        expect(on('2027-01-10').gospel).toMatch(/^Mark 1:1-/);
        expect(on('2027-02-10').psalm_proverbs).toBe('Psalm 51');
        expect(on('2027-03-26')).toMatchObject({ gospel: 'John 18, John 19:1-37', psalm_proverbs: 'Psalm 22' });
        expect(on('2027-03-28')).toMatchObject({ gospel: 'John 20:1-18', first_reading: expect.stringMatching(/^Joshua 1/) });
        expect(on('2027-11-28').first_reading).toBe('Isaiah 40');
        expect(on('2027-12-24').first_reading).toBe('Isaiah 66');
        expect(on('2027-12-25').gospel).toBe('Luke 2:1-20');
        expect(on('2027-12-31').first_reading).toBe('Revelation 22');
    });
});

it('every period has a name in Spanish', () => {
    for (const plan of BIBLE_PLANS) for (const day of upTo(PLAN_DAYS)) {
        const { period } = dayOfPlan(plan, day);
        expect(periodName(period, 'es')).not.toBe(period);
        expect(periodName(period, 'en')).toBe(period);
    }
});

it('what is saved and not known is the first plan', () => expect([null, '', 'x', 'gospel-2027'].map(planOf)).toEqual(['first', 'first', 'first', 'gospel-2027']));

describe('changing the plan', () => {
    const journey = (completed_days: number[], completed_chapters: Record<string, string[]> = {}) => ({ start_date: '2027-01-01', completed_days, completed_chapters });
    const pairs = [['first', 'gospel-2027'], ['gospel-2027', 'first']] as const;

    it.each(pairs)('%s to %s: the first nine days stay done, and nothing else is', (from, to) => {
        expect(inPlan(journey(upTo(9)), from, to).completed_days).toEqual(upTo(9));
        expect(inPlan(journey([]), from, to)).toEqual(journey([]));
    });

    it.each(pairs)('%s to %s and back: every day that was done is done again, and every chapter is there', (from, to) => {
        for (const days of [upTo(9), upTo(40), [1, 2, 5, 60, 61, 200], upTo(364), upTo(365)]) {
            const before = journey(days, { 41: ['Genesis 1', 'Éxodo 3'] });
            const back = inPlan(inPlan(before, from, to), to, from);
            for (const day of days) expect(back.completed_days, `${from}, day ${day} of ${days.length}`).toContain(day);
            expect(back.completed_chapters[41]).toEqual(expect.arrayContaining(['Genesis 1', 'Éxodo 3']));
        }
    });

    it.each(pairs)('%s to %s and back: also when days were read here and there', (from, to) => {
        // Always the same numbers, so that a failure can be repeated
        let seed = 7;
        const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
        for (let round = 0; round < 40; round++) {
            const part = next();
            const days = upTo(PLAN_DAYS).filter(() => next() < part);
            const chapters = Object.fromEntries(upTo(PLAN_DAYS).filter(() => next() < 0.1).map((day) => [day, [namesOf(from, day)[0]]]));
            const there = inPlan(journey(days, chapters), from, to);
            const back = inPlan(there, to, from);
            expect(days.filter((day) => !back.completed_days.includes(day)), `round ${round}`).toEqual([]);
            for (const [day, names] of Object.entries(chapters)) expect(back.completed_chapters[day]).toEqual(expect.arrayContaining(names));
            // Nor does it grow each time
            const again = inPlan(inPlan(back, from, to), to, from);
            expect(again).toEqual(back);
        }
    });

    it.each(pairs)('%s to %s: a day is only done when all of it was read', (from, to) => {
        const days = upTo(120);
        const read = days.flatMap((day) => refsOf(from, day));
        const verses = new Set(read.flatMap((ref) => paragraphsOf(books.en.get(ref.book)!, ref).flatMap((paragraph) => paragraph.verses.map(({ v }) => `${ref.book} ${ref.chapter}:${v}`))));
        const after = inPlan(journey(days), from, to);
        expect(after.completed_days.length).toBeGreaterThan(9);
        for (const day of after.completed_days) for (const ref of refsOf(to, day)) {
            for (const paragraph of paragraphsOf(books.en.get(ref.book)!, ref)) for (const { v } of paragraph.verses) if (v) expect(verses, `day ${day}`).toContain(`${ref.book} ${ref.chapter}:${v}`);
        }
        // And every chapter that was read is marked where the other plan asks for it
        for (const day of upTo(PLAN_DAYS)) {
            if (after.completed_days.includes(day)) continue;
            expect(namesOf(to, day).every((name) => hasChapter(after.completed_chapters[day], name)), `day ${day}`).toBe(false);
        }
    });

    it('the parts of a chapter make it whole, and one part does not', () => {
        const parts = upTo(PLAN_DAYS).filter((day) => /^Mark 1:/.test(dayOfPlan('gospel-2027', day).gospel ?? ''));
        expect(parts.length).toBeGreaterThan(1);
        const inMark = upTo(PLAN_DAYS).find((day) => namesOf('first', day).includes('Mark 1'))!;
        expect(hasChapter(inPlan(journey(parts), 'gospel-2027', 'first').completed_chapters[inMark], 'Mark 1')).toBe(true);
        expect(hasChapter(inPlan(journey(parts.slice(1)), 'gospel-2027', 'first').completed_chapters[inMark], 'Mark 1')).toBe(false);
    });

    it('read in Spanish, it counts too', () => {
        const day = upTo(PLAN_DAYS).find((one) => namesOf('first', one).includes('Mark 1'))!;
        expect(inPlan(journey([], { [day]: ['Marcos 1'] }), 'first', 'gospel-2027').completed_chapters[10]).toEqual([expect.stringMatching(/^Mark 1:1-/)]);
    });
});
