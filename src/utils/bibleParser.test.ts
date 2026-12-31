import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BIBLE_BOOKS } from './bibleBooks';
import { chapterNameForVoice, forVoice, getChapterChunks, getDailyReadingChunks, placeIn, placeInReading } from './bibleParser';
import { paragraphsOf, plainText, type BibleBookText } from './biblePassage';

describe('the response of a psalm', () => {
    it.each(['(17b)', '(2)', '(cf. 1)', '(see Luke 21:28)', '(1a; 3a)', '(7a , 8a)', '(Lc 21, 28)', '(cf 2a)'])('%s is not said', (verse) => {
        expect(getDailyReadingChunks(`R. ${verse} Invented response.\nInvented verse.`, 'en')).toEqual(['Response. Invented response.', 'Invented verse.']);
        expect(getDailyReadingChunks(`R. ${verse} Invented response.`, 'es')).toEqual(['Respuesta. Invented response.']);
    });

    it('words in brackets are said', () => {
        expect(getDailyReadingChunks('R. (or) Alleluia.', 'en')).toEqual(['Response. (or) Alleluia.']);
    });
});

describe('the name of a chapter for the voice', () => {
    it.each([
        ['Acts 1', 'en', 'Acts, 1'], ['1 Corinthians Chapter 13', 'en', '1 Corinthians, 13'], ['Proverbs 26:24-26', 'en', 'Proverbs, 26, verses 24 to 26'], ['Proverbs 3:5', 'en', 'Proverbs, 3, verse 5'],
        ['Josué Capítulo 1', 'es', 'Josué, 1'], ['Proverbios 26:24-26', 'es', 'Proverbios, 26, versículos 24 al 26'], ['Salmo 3:5', 'es', 'Salmo, 3, versículo 5'],
    ])('%s (%s) is said as "%s"', (title, language, said) => expect(chapterNameForVoice(title, language)).toBe(said));
});

describe('a chapter of the Bible in parts for the voice', () => {
    const joined = (text: string) => text.replace(/\s+/g, '');

    it.each(['en', 'es'])('no word is lost, no part is only a sign, and none is too long: %s', (language) => {
        for (const { id } of BIBLE_BOOKS) {
            const book = JSON.parse(readFileSync(`public/bible/v1/${language}/${id}.json`, 'utf8')) as BibleBookText;
            for (const { n } of book.chapters) {
                const text = plainText(paragraphsOf(book, { book: id, chapter: n }));
                const chunks = getChapterChunks(text);
                const where = `${id} ${n}`;
                if (joined(chunks.join('')) !== joined(text.replace(/\[\d+\]/g, ''))) expect(chunks.join(' '), where).toBe(text);
                for (const chunk of chunks) if (!/[\p{L}\d]/u.test(forVoice(chunk)) || /^([”’)\],.;:!?]|»\P{L})/u.test(chunk) || chunk.trim().length > 250) expect(chunk, where).toBe('a part with words');
            }
        }
    });

    it('a quotation ends in the part in which its last sentence is', () => {
        const long = 'word '.repeat(38).trim();
        expect(getChapterChunks(`[1] “${long}.” [2] He said: “¿${long}?”. And more.`)).toEqual([`“${long}.”`, 'He said:', `“¿${long}?”.`, 'And more.']);
    });

    it('the voice does not say the brackets around the additions to Esther', () => expect(forVoice('[He prayed to the Lord.]')).toBe('He prayed to the Lord.'));

    it('a place behind the end of the text is no place', () => {
        const text = 'One.\n\nTwo.\n\nThree.';
        expect([-1, 0, 1, 2, 30].map((saved) => placeIn(text, saved))).toEqual([-1, 0, 1, -1, -1]);
    });
});

describe('the place where a reading of the Mass was left', () => {
    const text = ['One.', 'Two.', 'Three.'].join('\n');
    it.each([[-1, -1], [0, 0], [1, 1], [2, -1], [9, -1]])('%i is %i in a text of three parts', (saved, place) => expect(placeInReading(text, 'en', saved)).toBe(place));
});
