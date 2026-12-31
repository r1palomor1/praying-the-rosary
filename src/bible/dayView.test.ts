import { describe, expect, it } from 'vitest';
import type { BibleReading } from '../utils/bibleReadings';
import { booksOf, chapterLabel, wordsOf, wordsToRead } from './dayView';

const chapter = (title: string, text = '[1] One two.\n\n[2] Three.') => ({ title, text, paragraphs: [] });

describe('the names on the page of a day', () => {
    it.each([
        ['Genesis 20', 'en', 'Chapter 20'], ['1 Reyes 3', 'es', 'Capítulo 3'], ['Psalms 119', 'en', 'Psalm 119'], ['Salmos 19', 'es', 'Salmo 19'],
        ['Luke 22:1-38', 'en', '22:1-38'], ['Song Of Solomon 2', 'en', 'Chapter 2'],
    ] as const)('%s, %s: %s', (title, language, label) => expect(chapterLabel(title, language)).toBe(label));

    it('chapters stand under their book, also when a reading has several', () => {
        expect(booksOf([chapter('1 Samuel 1'), chapter('1 Samuel 2'), chapter('Ruth 1')]).map(({ book, chapters }) => [book, chapters.length])).toEqual([['1 Samuel', 2], ['Ruth', 1]]);
    });
});

describe('what is left to read', () => {
    const readings: BibleReading[] = [{ status: 'ok', title: 'First', citation: 'x', chapters: [chapter('Genesis 1'), chapter('Genesis 2')] }, { status: 'failed', title: 'Second', citation: 'y' }];
    it('the words of what was not read, without the numbers of the verses', () => {
        expect(wordsOf(readings)).toBe(6);
        expect(wordsToRead(readings, (title) => title === 'Genesis 1', () => -1)).toBe(3);
        expect(wordsToRead(readings, () => false, (title) => (title === 'Genesis 1' ? 0 : -1)), 'from the place in the middle').toBe(4);
    });
});
