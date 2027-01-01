import { describe, expect, it } from 'vitest';
import { getDailyReadingChunks } from '../utils/bibleParser';
import { beginningOf, layOutReading } from './textOfReading';

const PSALM = 'R. (11a) Let all things be glad.\nSing a new song;\nsing, all you lands. R.\n\nTell his glory.\nR. Let all things be glad.';
const LONG = `Invented words go on here, ${'and on and on, with more of them; '.repeat(12)}to the end. And a last one.`;

describe('the words of a reading on the page', () => {
    it.each([['a psalm', PSALM], ['a long paragraph', LONG], ['marks of a page', 'One<br>two &amp; three\n[4] Four (5) five.']])('%s: the page and the voice count the same parts', (_, text) => {
        for (const language of ['en', 'es'] as const) {
            const pieces = layOutReading(text, language).flatMap(({ pieces }) => pieces);
            const chunks = getDailyReadingChunks(text, language);
            expect(pieces.map(({ part }) => part)).toEqual(chunks.map((_, index) => index));
            const voiceWords = language === 'es' ? /Respuesta\./g : /Response\./g;
            expect(pieces.map(({ text: words }) => words)).toEqual(chunks.map((chunk) => chunk.replace(voiceWords, 'R.')));
        }
    });

    it('a response is written "R.", as in a missal, and stands out', () => {
        const lines = layOutReading(PSALM, 'en');
        expect(lines.map(({ isResponse }) => isResponse)).toEqual([true, false, false, false, true]);
        expect(lines[0].pieces[0].text).toBe('R. Let all things be glad.');
    });
});

it('the first words on the card: the answer of a psalm, the verse of an Alleluia, or the beginning', () => {
    expect(beginningOf(PSALM)).toBe('Let all things be glad.');
    expect(beginningOf('R. Alleluia, alleluia.\nInvented verse.\nR. Alleluia, alleluia.')).toBe('Invented verse.');
    expect(beginningOf('R. Aleluya, aleluya.')).toBe('');
    expect(beginningOf(LONG)).toMatch(/^Invented words go on here, .{80,}\w…$/);
});
