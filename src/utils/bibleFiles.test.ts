/** Checks public/bible/v1, which scripts/bible/import-ebible.mjs makes. */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIBLE_BOOKS } from './bibleBooks';
import type { BibleBookText } from './biblePassage';

const read = (path: string) => readFileSync(`public/bible/v1/${path}`, 'utf8');
/** The numbers of the verses of every chapter. */
const verses: Record<string, string[]> = {};

describe.each(['en', 'es'] as const)('the Bible in %s', (language) => {
    const index = JSON.parse(read(`${language}/index.json`)) as { edition: string; date: string; sha256: string; bytes: number; books: { id: string; chapters: number; bytes: number }[] };

    it('says where it comes from', () => {
        expect(index.edition).toBe({ en: 'eng-web-c', es: 'spabll' }[language]);
        expect(index.date).toMatch(/^\d{4}-\d\d-\d\d$/);
        expect(index.sha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it('has the 73 books and nothing else, as the list says', () => {
        expect(index.books.map(({ id }) => id)).toEqual(BIBLE_BOOKS.map(({ id }) => id));
        expect(readdirSync(`public/bible/v1/${language}`).sort()).toEqual([...BIBLE_BOOKS.map(({ id }) => `${id}.json`), 'index.json'].sort());
        for (const { id, bytes } of index.books) expect(Buffer.byteLength(read(`${language}/${id}.json`)), id).toBe(bytes);
        expect(index.books.reduce((sum, { bytes }) => sum + bytes, 0)).toBe(index.bytes);
    });

    it('has every chapter, with words in it, and no marks', () => {
        for (const { id, chapters, [language]: name } of BIBLE_BOOKS) {
            const book = JSON.parse(read(`${language}/${id}.json`)) as BibleBookText;
            expect([book.id, book.name], id).toEqual([id, name]);
            expect(book.chapters.map(({ n }) => n), id).toEqual(Array.from({ length: chapters }, (_, index) => index + 1));
            for (const { n, paragraphs } of book.chapters) {
                const all = paragraphs.flatMap((paragraph) => paragraph.verses);
                const text = all.map(({ t }) => t).join(' ');
                const where = `${id} ${n}`;
                expect(text, where).toMatch(/\p{L}{2}/u);
                expect(text, where).not.toMatch(/[†*\\<>&|]/);
                const numbers = all.map(({ v }) => v).filter(Boolean);
                expect(numbers[0], where).toBe('1');
                expect(numbers.map(Number), where).toEqual([...new Set(numbers.map(Number))].sort((a, b) => a - b));
                (verses[where] ??= numbers);
                expect(numbers, `${where}: the same verses in both languages`).toEqual(verses[where]);
            }
        }
    });
});
