import { beforeEach, describe, expect, it, vi } from 'vitest';
import firstPlan from '../data/bibleInYearPlan.json';
import gospelPlan from '../data/biblePlanGospel2027.json';
import { installFakeBible } from '../test/fakeBible';
import type { Language } from '../types';
import { bibleBookNames } from './bibleBooks';
import { citationsOf } from './biblePlans';
import { chaptersOf, isWhole, nameOfReading, partsOf, progressOfDay, type BibleReading } from './bibleReadings';

const ok = (...chapters: { title: string; text: string }[]): BibleReading => ({ status: 'ok', title: 'First Reading', citation: 'Genesis 1-2', chapters });
const failed: BibleReading = { status: 'failed', title: 'First Reading', citation: 'Genesis 1-2' };
const one = { title: 'Genesis 1', text: '[1] One.' };
const two = { title: 'Genesis 2', text: '[1] Two.' };
const DAY = { day: 1, period: 'Early World', first_reading: 'Genesis 1-2', second_reading: 'Tobit 1', psalm_proverbs: 'Psalm 19' };
const TITLES = { firstReading: 'First', secondReading: 'Second', psalmProverbs: 'Psalm', gospel: 'Gospel' };

describe('the parts of a reading', () => {
    it('are its chapters', () => {
        expect(partsOf(ok(one, two))).toEqual([one, two]);
        expect(chaptersOf(ok(one, two))).toEqual([one, two]);
        expect(isWhole([ok(one)])).toBe(true);
    });

    it('a reading that failed has none', () => {
        expect(partsOf(failed)).toEqual([{ title: 'Genesis 1-2', text: null }]);
        expect(chaptersOf(failed)).toEqual([]);
        expect(isWhole([ok(one), failed])).toBe(false);
        expect(isWhole([])).toBe(false);
    });
});

describe('loading a day', () => {
    let internet: ReturnType<typeof installFakeBible>;
    beforeEach(() => {
        vi.resetModules();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        internet = installFakeBible();
        return () => vi.restoreAllMocks();
    });
    const load = async (day = DAY, language: Language = 'en') => (await import('./bibleReadings')).loadBibleDay(day, language, TITLES);

    it('gives every reading, with the names under which chapters are saved', async () => {
        const readings = await load();
        expect(readings.map(({ status, title }) => [status, title])).toEqual([['ok', 'First'], ['ok', 'Second'], ['ok', 'Psalm']]);
        expect(readings.map((reading) => chaptersOf(reading).map(({ title }) => title))).toEqual([['Genesis 1', 'Genesis 2'], ['Tobit 1'], ['Psalms 19']]);
        expect(chaptersOf(readings[0])[0].text).toMatch(/^\[1\] In the beginning, God created the heavens and the earth\. \[2\] /);
        expect(isWhole(readings)).toBe(true);
        expect((await load(DAY, 'es')).map((reading) => chaptersOf(reading).map(({ title }) => title))).toEqual([['Génesis 1', 'Génesis 2'], ['Tobías 1'], ['Salmos 19']]);
    });

    it('one that fails does not take the others along, and no text is invented for it', async () => {
        for (const answer of ['offline', 'missing', 'start page', 'damaged'] as const) {
            vi.resetModules();
            internet = installFakeBible();
            internet.state.answer = (url) => (url.includes('TOB') ? answer : 'ok');
            const readings = await load();
            expect(readings.map(({ status }) => status)).toEqual(['ok', 'failed', 'ok']);
            expect(readings[1]).toEqual({ status: 'failed', title: 'Second', citation: 'Tobit 1' });
            expect(isWhole(readings)).toBe(false);
        }
    });

    it('a citation that nobody can read fails too', async () => {
        const [first, ...others] = await load({ ...DAY, first_reading: 'Genesis 99' });
        expect(first).toEqual({ status: 'failed', title: 'First', citation: 'Genesis 99' });
        expect(others.every(({ status }) => status === 'ok')).toBe(true);
    });
});

describe('how far a day is', () => {
    const both = ok(one, two);
    it('counts what was read', () => {
        expect(progressOfDay([both], () => false, () => -1)).toBe(0);
        expect(progressOfDay([both], (title) => title === 'Genesis 1', () => -1)).toBe(50);
        expect(progressOfDay([both], () => true, () => -1)).toBe(100);
        expect(progressOfDay([], () => true, () => -1)).toBe(0);
    });

    it('is never all of it while something is missing', () => {
        expect(progressOfDay([both, failed], () => true, () => -1)).toBe(99);
        expect(progressOfDay([failed], () => true, () => -1)).toBe(0);
    });

    it('a place saved in a longer text of before does not count', () => {
        const long = ok({ title: 'Genesis 1', text: 'One.\n\nTwo.\n\nThree.\n\nFour.' });
        expect([0, 2, 3, 40].map((saved) => progressOfDay([long], () => false, () => saved))).toEqual([25, 75, 0, 0]);
    });
});

describe('the name of a reading', () => {
    it('is in Spanish too, for every reading of the plans', () => {
        const spanish = new Set(Object.values(bibleBookNames));
        const names = [...firstPlan, ...gospelPlan].flatMap(citationsOf);
        for (const name of names) {
            expect(nameOfReading(name, 'en')).toBe(name);
            const books = nameOfReading(name, 'es').split(/,\s*(?=[123] |\p{Lu})/u).map((part) => part.replace(/\s+\d[\d:,\s-]*$/, '').replace(/,$/, ''));
            for (const book of books) expect(spanish, name).toContain(book);
        }
        expect(nameOfReading('2 Kings 4', 'es')).toBe('2 Reyes 4');
        expect(nameOfReading('Song of Solomon 1-2', 'es')).toBe('Cantar de los Cantares 1-2');
        expect(nameOfReading('2 John, 3 John', 'es')).toBe('2 Juan, 3 Juan');
        expect(nameOfReading('Génesis 2', 'es')).toBe('Génesis 2');
    });
});
