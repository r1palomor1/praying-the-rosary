/**
 * What a citation asks for: "Luke 20-22:38" is Luke 20, Luke 21 and Luke 22:1-38.
 * It never guesses: what it cannot read gives an empty list. JavaScript, because the server reads it too (api/bible.js).
 */
import { bookNamed, bookOf } from './bibleBooks.js';

/**
 * A chapter, or some verses of it. Without verses it is the whole chapter.
 * @typedef {object} BibleRef
 * @property {string} book As in bibleBooks.js
 * @property {number} chapter
 * @property {number} [fromVerse]
 * @property {number} [toVerse]
 */

/**
 * Citations of the plan of the year that do not say what they mean. Nothing here is worked out.
 *
 * Esther is cited with the chapter numbers of the old Latin Bible, where the Greek additions stand at the end, as
 * chapters 11 to 16. In our editions they are in their place in the story:
 *
 *   old 11:2 - 12:6  the dream            now in 1:1        old 14       the prayer of Esther    now in 4:29-47
 *   old 13:1-7       the letter of Haman  now in 3:13       old 15       before the king         now in 5:1-2
 *   old 13:8-18      Mordecai's prayer    now in 4:18-28    old 16       the letter of the king  now in 8:13
 *   old 10:4 - 11:1  the dream explained  now in 10:4-14
 *
 * Day 321 is written "Luke 22:39-24": from Luke 22:39 to the end of chapter 24, the Passion and the Resurrection.
 *
 * @type {Readonly<Record<string, readonly BibleRef[]>>}
 */
const AS_IN_THE_PLAN = {
    'Esther 3, 13': [{ book: 'EST', chapter: 3 }],
    'Esther 4, 14': [{ book: 'EST', chapter: 4 }],
    'Esther 15, 6-7': [{ book: 'EST', chapter: 5 }, { book: 'EST', chapter: 6 }, { book: 'EST', chapter: 7 }],
    'Esther 8, 16': [{ book: 'EST', chapter: 8 }],
    'Esther 9-11': [{ book: 'EST', chapter: 9 }, { book: 'EST', chapter: 10 }],
    'Esther 10-12': [{ book: 'EST', chapter: 10 }, { book: 'EST', chapter: 1, fromVerse: 1, toVerse: 1 }],
    'Luke 22:39-24': [{ book: 'LUK', chapter: 22, fromVerse: 39, toVerse: 71 }, { book: 'LUK', chapter: 23 }, { book: 'LUK', chapter: 24 }],
};

/** "3 John 1": a name, and perhaps numbers after it. */
const WITH_BOOK = /^((?:[1-3] ?)?\p{L}[\p{L}. ]*?)(?: (\d.*))?$/u;
/** "7", "1-5", "8b-12", "3:16", "20-22:38" or "1:5-2:3". The letters stand for a part of a verse; the whole verse is shown. */
const NUMBERS = /^(?:(\d+):)?(\d+)[a-z]{0,3}(?:-(?:(\d+):)?(\d+)[a-z]{0,3})?$/;

/** What is written, before it is checked whether the chapters exist. @param {string} citation @returns {BibleRef[]} */
function read(citation) {
    /** @type {BibleRef[]} */
    const refs = [];
    /** @type {import('./bibleBooks.js').BibleBook | undefined} */
    let book;
    let chapter = 0;
    let isInVerses = false;

    const text = citation.replace(/[\u2010-\u2015]/g, '-').replace(/\s*([-:])\s*/g, '$1').replace(/\s+/g, ' ').trim();
    for (const piece of text.split(/\s*[,;]\s*| (?:and|y) /)) {
        const [, name, after] = piece.match(WITH_BOOK) ?? [];
        const named = name && bookNamed(name.replace(/\./g, ''));
        if (named) {
            book = named;
            isInVerses = false;
        }
        if (!book) return [];
        const hasOneChapter = book.chapters === 1;
        if (named && !after) {
            if (!hasOneChapter) return [];
            refs.push({ book: book.id, chapter: 1 });
            continue;
        }

        const numbers = (named ? after : piece).match(NUMBERS);
        if (!numbers) return [];
        const [startChapter, first, endChapter, last] = numbers.slice(1).map((number) => (number === undefined ? undefined : Number(number)));
        if (first === undefined) return [];

        // "Jude 1" is all of it, "Jude 17-25" are verses
        const areVerses = startChapter !== undefined || isInVerses || (hasOneChapter && (first > 1 || last !== undefined));
        if (!areVerses && endChapter === undefined) {
            for (let n = first; n <= (last ?? first); n++) refs.push({ book: book.id, chapter: n });
            if ((last ?? first) < first) return [];
            continue;
        }
        const from = areVerses ? (startChapter ?? (isInVerses ? chapter : 1)) : first;
        const to = endChapter ?? from;
        const toVerse = last ?? first;
        if (to < from || (to === from && areVerses && toVerse < first)) return [];
        for (let n = from; n <= to; n++) {
            const begins = n === from && areVerses ? first : 1;
            refs.push({ book: book.id, chapter: n, ...((begins > 1 || n === to) && { fromVerse: begins }), ...(n === to && { toVerse }) });
        }
        chapter = to;
        isInVerses = true;
    }
    return refs;
}

/** @param {readonly BibleRef[]} refs @returns {BibleRef[]} */
const ifTheyExist = (refs) => (refs.every(({ book, chapter, fromVerse = 1 }) => chapter >= 1 && chapter <= bookOf(book).chapters && fromVerse >= 1) ? [...refs] : []);

/** A citation with the chapter numbers of our Bible, as in the plan of the year. @param {string} citation @returns {BibleRef[]} */
export const parseCitation = (citation) => ifTheyExist(AS_IN_THE_PLAN[citation.trim()] ?? read(citation));

/**
 * Where the readings of the Mass count otherwise than our Bible. `verses` of that chapter are verses of `chapter` here,
 * each with `plus` added to its number.
 * @type {readonly { book: string, at: number, verses: readonly [from: number, to: number], chapter: number, plus: number }[]}
 */
const MASS_NUMBERS = [
    { book: 'MAL', at: 3, verses: [19, 24], chapter: 4, plus: -18 },
    { book: 'JOL', at: 3, verses: [1, 5], chapter: 2, plus: 27 },
    { book: 'JOL', at: 4, verses: [1, 21], chapter: 3, plus: 0 },
];

/** A citation of the readings of the Mass. @param {string} citation @returns {BibleRef[]} */
export function parseMassCitation(citation) {
    return ifTheyExist(read(citation).flatMap((ref) => {
        const { book, chapter, fromVerse = 1, toVerse = Infinity } = ref;
        const other = MASS_NUMBERS.find((row) => row.book === book && row.at === chapter);
        if (!other || toVerse < other.verses[0]) return [ref];
        const [first, last] = other.verses;
        const moved = { book, chapter: other.chapter, fromVerse: Math.max(fromVerse, first) + other.plus, toVerse: Math.min(toVerse, last) + other.plus };
        return fromVerse < first ? [{ book, chapter, fromVerse, toVerse: first - 1 }, moved] : [moved];
    }));
}
