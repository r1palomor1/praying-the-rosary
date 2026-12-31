/** T4.4.3: a chapter that was read counts in both languages. */
import { describe, expect, it } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { chapterId, hasChapter } from './bibleChapterId';
import { titleOf } from './biblePassage';
import { parseCitation } from './bibleRefs';

describe('the same chapter in two languages', () => {
    it('all chapters of the 365 days, and no two of one day are mixed up', () => {
        for (const { day, first_reading, second_reading, psalm_proverbs } of biblePlan) {
            const refs = [first_reading, second_reading, psalm_proverbs].flatMap((citation) => parseCitation(citation ?? ''));
            const [en, es] = (['en', 'es'] as const).map((language) => refs.map((ref) => chapterId(titleOf(ref, language))));
            expect(es, `day ${day}`).toEqual(en);
            expect(new Set(en).size, `day ${day}`).toBe(new Set(refs.map((ref) => titleOf(ref, 'en'))).size);
            for (const id of en) expect(id).toMatch(/^[0-9A-Z]{3} \d/);
        }
    });

    it.each([
        ['Genesis 1', 'Génesis 1'], ['Psalms 19', 'Salmos 19'], ['Psalm 19', 'Salmos 19'], ['Song Of Solomon 1', 'Cantares 1'],
        ['1 Kings 3', '1 Reyes 3'], ['Proverbs 26:24-26', 'Proverbios 26:24-26'], ['Psalm 119:1-88', 'Salmos 119:1-88'],
    ])('%s is %s', (en, es) => {
        expect(chapterId(en)).toBe(chapterId(es));
        expect(hasChapter([en], es)).toBe(true);
        expect(hasChapter([es], en)).toBe(true);
    });

    it.each([['Genesis 1', 'Génesis 11'], ['Proverbs 1:1-7', 'Proverbios 1:8-19'], ['1 Samuel 3', '2 Samuel 3'], ['Invented book 1', 'Libro inventado 1']])('%s is not %s', (one, other) =>
        expect(hasChapter([one], other)).toBe(false));

    it('a name that is not known counts only as itself', () => {
        expect(hasChapter(['First Reading'], 'First Reading')).toBe(true);
        expect(hasChapter(undefined, 'Genesis 1')).toBe(false);
    });
});
