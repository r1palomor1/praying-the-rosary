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
const NUMBERS = /^(?:(\d+):)?(\d+)[a-z]*(?:-(?:(\d+):)?(\d+)[a-z]*)?$/;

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
 * Where the readings of the Mass count otherwise than our Bible, as the Hebrew Bible does: verses `from` to `to` of a
 * chapter there are verses of `chapter` here, each with `plus` added to its number.
 * @type {readonly (readonly [book: string, at: number, from: number, to: number, chapter: number, plus: number])[]}
 */
export const MASS_NUMBERS = [
    ['GEN', 32, 1, 1, 31, 54], ['GEN', 32, 2, 33, 32, -1],
    ['EXO', 7, 26, 29, 8, -25], ['EXO', 8, 1, 28, 8, 4], ['EXO', 21, 37, 37, 22, -36], ['EXO', 22, 1, 30, 22, 1],
    ['LEV', 5, 20, 26, 6, -19], ['LEV', 6, 1, 23, 6, 7],
    ['NUM', 17, 1, 15, 16, 35], ['NUM', 17, 16, 28, 17, -15], ['NUM', 30, 1, 1, 29, 39], ['NUM', 30, 2, 17, 30, -1],
    ['DEU', 13, 1, 1, 12, 31], ['DEU', 13, 2, 19, 13, -1], ['DEU', 23, 1, 1, 22, 29], ['DEU', 23, 2, 26, 23, -1],
    ['DEU', 28, 69, 69, 29, -68], ['DEU', 29, 1, 28, 29, 1],
    ['1SA', 21, 1, 1, 20, 41], ['1SA', 21, 2, 16, 21, -1], ['1SA', 24, 1, 1, 23, 28], ['1SA', 24, 2, 23, 24, -1],
    ['2SA', 19, 1, 1, 18, 32], ['2SA', 19, 2, 44, 19, -1],
    ['1KI', 5, 1, 14, 4, 20], ['1KI', 5, 15, 32, 5, -14], ['2KI', 12, 1, 1, 11, 20], ['2KI', 12, 2, 22, 12, -1],
    ['1CH', 5, 27, 41, 6, -26], ['1CH', 6, 1, 66, 6, 15],
    ['2CH', 1, 18, 18, 2, -17], ['2CH', 2, 1, 17, 2, 1], ['2CH', 13, 23, 23, 14, -22], ['2CH', 14, 1, 14, 14, 1],
    ['NEH', 3, 33, 38, 4, -32], ['NEH', 4, 1, 17, 4, 6], ['NEH', 10, 1, 1, 9, 37], ['NEH', 10, 2, 40, 10, -1],
    ['JOB', 40, 25, 32, 41, -24], ['JOB', 41, 1, 26, 41, 8],
    ['ECC', 4, 17, 17, 5, -16], ['ECC', 5, 1, 19, 5, 1], ['SNG', 7, 1, 1, 6, 12], ['SNG', 7, 2, 14, 7, -1],
    ['ISA', 8, 23, 23, 9, -22], ['ISA', 9, 1, 20, 9, 1], ['ISA', 64, 1, 11, 64, 1],
    ['JER', 8, 23, 23, 9, -22], ['JER', 9, 1, 25, 9, 1], ['EZK', 21, 1, 5, 20, 44], ['EZK', 21, 6, 37, 21, -5],
    ['DAN', 3, 98, 100, 4, -97], ['DAN', 4, 1, 34, 4, 3], ['DAN', 6, 1, 1, 5, 30], ['DAN', 6, 2, 29, 6, -1],
    ['HOS', 2, 1, 2, 1, 9], ['HOS', 2, 3, 25, 2, -2], ['HOS', 12, 1, 1, 11, 11], ['HOS', 12, 2, 15, 12, -1],
    ['HOS', 14, 1, 1, 13, 15], ['HOS', 14, 2, 10, 14, -1],
    ['JOL', 3, 1, 5, 2, 27], ['JOL', 4, 1, 21, 3, 0], ['JON', 2, 1, 1, 1, 16], ['JON', 2, 2, 11, 2, -1],
    ['MIC', 4, 14, 14, 5, -13], ['MIC', 5, 1, 14, 5, 1], ['NAM', 2, 1, 1, 1, 14], ['NAM', 2, 2, 14, 2, -1],
    ['ZEC', 2, 1, 4, 1, 17], ['ZEC', 2, 5, 17, 2, -4], ['MAL', 3, 19, 24, 4, -18],
    // Not the Hebrew Bible, but other old copies
    ['ROM', 16, 25, 27, 14, -1], ['2CO', 13, 13, 13, 13, 1],
];

/** The title of these psalms is the first verse at Mass, or the first two. In our Bible it has no number. */
const IS_VERSE_1 = [3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57, 58, 59,
    61, 62, 63, 64, 65, 67, 68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142];
const ARE_VERSES_1_AND_2 = [51, 52, 54, 60];
/** How many verses the title of a psalm is at Mass. @param {number} psalm */
export const versesOfTitle = (psalm) => (IS_VERSE_1.includes(psalm) ? 1 : ARE_VERSES_1_AND_2.includes(psalm) ? 2 : 0);

/**
 * Passages of books that have come down in two versions. In Tobit and Sirach our Bible has the shorter one.
 * @type {Readonly<Record<string, string>>}
 */
const ONLY_AT_MASS = {
    'Tobit 6:10-11; 7:1bcde, 9-17; 8:4-9a': 'Tobit 6:9-10; 7:1, 8-18; 8:4-8',
    'Sirach 17:20-24': 'Sirach 17:24-29',
    'Sirach 36:1, 4-5a, 10-17': 'Sirach 36:1-2, 5-6, 11-17',
    // Of verse 19 the Mass reads the second half, which is 64:1 here
    'Isaiah 63:16b-17, 19b; 64:2-7': 'Isaiah 63:16-17; 64:1, 3-8',
};

/** @param {BibleRef} ref @returns {BibleRef[]} */
function inOurNumbers({ book, chapter, fromVerse, toVerse }) {
    const isWhole = fromVerse === undefined && toVerse === undefined;
    const title = book === 'PSA' ? versesOfTitle(chapter) : 0;
    if (title > 0) {
        if (isWhole) return [{ book, chapter }];
        // The last verse of Psalm 13 is two verses here
        const last = toVerse !== undefined && toVerse - title + (chapter === 13 && toVerse === 6 ? 1 : 0);
        return [{ book, chapter, fromVerse: Math.max((fromVerse ?? 1) - title, 1), ...(last !== false && { toVerse: Math.max(last, 1) }) }];
    }
    const rows = MASS_NUMBERS.filter(([id, at]) => id === book && at === chapter);
    if (rows.length === 0) return [{ book, chapter, ...(fromVerse !== undefined && { fromVerse }), ...(toVerse !== undefined && { toVerse }) }];

    /** @type {BibleRef[]} */
    const refs = [];
    let next = fromVerse ?? 1;
    const end = toVerse ?? Infinity;
    for (const [, , first, last, moved, plus] of rows) {
        if (next > last || end < first) continue;
        if (next < first) refs.push({ book, chapter, fromVerse: next, toVerse: first - 1 });
        refs.push({ book, chapter: moved, fromVerse: Math.max(next, first) + plus, toVerse: Math.min(end, last) + plus });
        next = last + 1;
    }
    if (next <= end && end !== Infinity) refs.push({ book, chapter, fromVerse: next, toVerse: end });
    return refs;
}

/** "7-8a, 8b-9" are two halves of verse 8. Whole verses are shown, so it must not come twice. @param {readonly BibleRef[]} refs @returns {BibleRef[]} */
function withoutTwice(refs) {
    /** @type {BibleRef[]} */
    const once = [];
    for (const ref of refs) {
        const before = once.at(-1);
        const end = before?.book === ref.book && before.chapter === ref.chapter ? before.toVerse : undefined;
        const begin = ref.fromVerse ?? 1;
        if (end === undefined || begin < (before?.fromVerse ?? 1) || begin > end) once.push(ref);
        else if ((ref.toVerse ?? Infinity) > end) once.push({ ...ref, fromVerse: end + 1 });
    }
    return once;
}

/** A citation of the readings of the Mass. @param {string} citation @returns {BibleRef[]} */
export const parseMassCitation = (citation) => {
    const own = ONLY_AT_MASS[citation.trim()];
    return withoutTwice(ifTheyExist(own ? read(own) : read(citation).flatMap(inOurNumbers)));
};
