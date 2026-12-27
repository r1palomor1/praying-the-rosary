import { afterEach, describe, expect, it, vi } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { bibleBookNames } from './bibleBooks';
import { chaptersOf, isWhole, loadBibleDay, nameOfReading, partsOf, progressOfDay, type BibleReading } from './bibleReadings';

const ok = (text: string, citation = 'Genesis 1-2'): BibleReading => ({ status: 'ok', title: 'First Reading', citation, text });
const failed: BibleReading = { status: 'failed', title: 'First Reading', citation: 'Genesis 1-2' };
const DAY = { day: 1, period: 'Early World', first_reading: 'Genesis 1-2', second_reading: 'Tobit 1', psalm_proverbs: 'Psalm 19' };
const TITLES = { firstReading: 'First', secondReading: 'Second', psalmProverbs: 'Psalm' };

/** What the server answers for each reading: a text, a status, or nothing at all. */
const answer = (replies: Record<string, string | number | null | undefined>) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        const reply = replies[new URL(url, 'https://test').searchParams.get('citation')!];
        if (reply === undefined) throw new TypeError('Failed to fetch');
        return typeof reply === 'number' ? new Response('{"error":"x"}', { status: reply }) : new Response(JSON.stringify({ text: reply }));
    }));
const load = () => loadBibleDay('/api', DAY, 'en', TITLES);

afterEach(() => vi.unstubAllGlobals());

describe('the parts of a reading', () => {
    it('are its chapters', () => {
        expect(partsOf(ok('### Genesis Chapter 1\n\n[1] One.\n\n### Génesis Capítulo 2\n\n[1] Two.'))).toEqual([{ title: 'Genesis 1', text: '[1] One.' }, { title: 'Génesis 2', text: '[1] Two.' }]);
        expect(partsOf(ok('A text without chapters.'))).toEqual([{ title: 'Genesis 1-2', text: 'A text without chapters.' }]);
    });

    it('a chapter that the server does not have is missing, and is no text to read', () => {
        for (const nothing of ['Text unavailable.', '', '[1] [2]']) {
            const reading = ok(`### Genesis Chapter 1\n\n[1] One.\n\n### Genesis Chapter 2\n\n${nothing}`);
            expect(partsOf(reading)).toEqual([{ title: 'Genesis 1', text: '[1] One.' }, { title: 'Genesis 2', text: null }]);
            expect(chaptersOf(reading)).toEqual([{ title: 'Genesis 1', text: '[1] One.' }]);
            expect(isWhole([reading])).toBe(false);
        }
    });

    it('these words inside a real text change nothing', () => {
        expect(isWhole([ok('### Genesis Chapter 1\n\n[1] He said: Text unavailable. And more.')])).toBe(true);
    });

    it('a reading that failed has none', () => {
        expect(chaptersOf(failed)).toEqual([]);
        expect(isWhole([ok('One.'), failed])).toBe(false);
        expect(isWhole([])).toBe(false);
    });
});

describe('loading a day', () => {
    it('gives every reading', async () => {
        answer({ 'Genesis 1-2': 'One.', 'Tobit 1': 'Two.', 'Psalm 19': 'Three.' });
        const readings = await load();
        expect(readings.map(({ status, title }) => [status, title])).toEqual([['ok', 'First'], ['ok', 'Second'], ['ok', 'Psalm']]);
        expect(isWhole(readings)).toBe(true);
    });

    it('one that fails does not take the others along, and no text is invented for it', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        for (const reply of [500, 404, undefined, '', null, 'Text unavailable.', '### Tobit Chapter 1\n\nText unavailable.']) {
            answer({ 'Genesis 1-2': 'One.', 'Tobit 1': reply, 'Psalm 19': 'Three.' });
            const readings = await load();
            expect(readings.map(({ status }) => status)).toEqual(['ok', 'failed', 'ok']);
            expect(readings[1]).toEqual({ status: 'failed', title: 'Second', citation: 'Tobit 1' });
            expect(isWhole(readings)).toBe(false);
        }
    });
});

describe('how far a day is', () => {
    const two = ok('### Genesis Chapter 1\n\nOne.\n\n### Genesis Chapter 2\n\nTwo.');
    it('counts what was read', () => {
        expect(progressOfDay([two], () => false, () => -1)).toBe(0);
        expect(progressOfDay([two], (title) => title === 'Genesis 1', () => -1)).toBe(50);
        expect(progressOfDay([two], () => true, () => -1)).toBe(100);
        expect(progressOfDay([], () => true, () => -1)).toBe(0);
    });

    it('is never all of it while something is missing', () => {
        expect(progressOfDay([two, failed], () => true, () => -1)).toBe(99);
        expect(progressOfDay([failed], () => true, () => -1)).toBe(0);
    });
});

describe('the name of a reading', () => {
    it('is in Spanish too, for every reading of the plan', () => {
        const spanish = new Set(Object.values(bibleBookNames));
        const names = biblePlan.flatMap((day) => [day.first_reading, day.second_reading ?? '', day.psalm_proverbs]).filter(Boolean);
        for (const name of names) {
            expect(nameOfReading(name, 'en')).toBe(name);
            const books = nameOfReading(name, 'es').split(/,\s*(?=[123] )/).map((part) => part.replace(/\s+\d[\d:,\s-]*$/, '').replace(/,$/, ''));
            for (const book of books) expect(spanish, name).toContain(book);
        }
        expect(nameOfReading('2 Kings 4', 'es')).toBe('2 Reyes 4');
        expect(nameOfReading('Song of Solomon 1-2', 'es')).toBe('Cantar de los Cantares 1-2');
        expect(nameOfReading('2 John, 3 John', 'es')).toBe('2 Juan, 3 Juan');
        expect(nameOfReading('Génesis 2', 'es')).toBe('Génesis 2');
    });
});
