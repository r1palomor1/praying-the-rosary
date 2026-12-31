import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getChapterChunks } from '../utils/bibleParser';
import { plainText, type BibleBookText, type BibleParagraph } from '../utils/biblePassage';
import { layOut } from './verses';

const bare = (text: string) => text.replace(/\s/g, '');
const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

describe('how a chapter stands on the page', () => {
    it('prose: numbers of the verses, and a space between two of them', () => {
        const [paragraph] = layOut([{ kind: 'prose', verses: [{ v: '1', t: 'One is here.' }, { v: '2', t: 'Two is here.' }] }]);
        expect(paragraph).toEqual({ kind: 'prose', lines: [{ indent: 0, pieces: [{ verse: '1', text: 'One is here. ', part: 0 }, { verse: '2', text: 'Two is here.', part: 0 }] }] });
    });

    it('poetry: its lines and how far they stand to the right', () => {
        const [paragraph] = layOut([{ kind: 'poetry', verses: [{ v: '1', t: 'One,\n\ttwo.' }, { v: '2', t: '\nThree,\n\tfour.' }] }]);
        expect(paragraph.lines.map(({ indent, pieces }) => [indent, pieces.map(({ verse, text }) => `${verse ?? ''}|${text}`).join('')])).toEqual([[0, '1|One,'], [1, '|two.'], [0, '2|Three,'], [1, '|four.']]);
    });

    it('a heading is not read aloud', () => {
        expect(layOut([{ kind: 'heading', verses: [{ v: '', t: 'A Psalm.' }] }, { kind: 'prose', verses: [{ v: '1', t: 'One.' }] }])
            .map(({ lines }) => lines[0].pieces[0].part)).toEqual([-1, 0]);
    });
});

for (const language of ['en', 'es'] as const) {
    describe(`the whole Bible, ${language}`, () => {
        const folder = `public/bible/v1/${language}`;
        const chapters = readdirSync(folder).filter((file) => file !== 'index.json').flatMap((file) => {
            const { id, chapters } = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')) as BibleBookText;
            return chapters.map(({ n, paragraphs }) => ({ name: `${id} ${n}`, paragraphs }));
        });

        it('no word is lost or changed, every verse has its number, and every part of the voice is found again', () => {
            const wrong: string[] = [];
            for (const { name, paragraphs } of chapters) {
                const page = layOut(paragraphs);
                const isSpoken = ({ kind }: { kind: BibleParagraph['kind'] }) => kind !== 'heading';
                const pieces = page.filter(isSpoken).flatMap(({ lines }) => lines.flatMap(({ pieces }) => pieces));
                if (bare(pieces.map(({ text }) => text).join('')) !== bare(paragraphs.filter(isSpoken).flatMap(({ verses }) => verses.map(({ t }) => t)).join(''))) wrong.push(`${name}: words`);
                if (pieces.flatMap(({ verse }) => verse ?? []).join() !== paragraphs.filter(isSpoken).flatMap(({ verses }) => verses.flatMap(({ v }) => v || [])).join()) wrong.push(`${name}: numbers`);
                getChapterChunks(plainText(paragraphs)).forEach((chunk, part) => {
                    const shown = pieces.filter((piece) => piece.part === part).map(({ text }) => text).join('');
                    if (letters(shown) !== letters(chunk)) wrong.push(`${name}, part ${part}: "${chunk}" is "${shown}"`);
                });
            }
            expect(chapters.length).toBeGreaterThan(1300);
            expect(wrong).toEqual([]);
        }, 30_000);
    });
}
