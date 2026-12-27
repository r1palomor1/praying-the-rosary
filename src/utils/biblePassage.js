/**
 * The verses of a passage, out of a book of public/bible/v1, and the simple text of them.
 * JavaScript, because the server uses it too (api/bible.js). How a book is written down: scripts/bible/README.md
 */
import { bookOf } from './bibleBooks.js';

/**
 * @typedef {import('./bibleRefs.js').BibleRef} BibleRef
 * @typedef {{ v: string, t: string }} BibleVerse `v` is empty where a verse goes on in another paragraph
 * @typedef {{ kind: 'prose' | 'poetry' | 'heading', verses: BibleVerse[] }} BibleParagraph
 * @typedef {{ id: string, name: string, chapters: { n: number, paragraphs: BibleParagraph[] }[] }} BibleBookText
 */

/** The verses that are asked for, with the headings above them. Empty when there are none. @param {BibleBookText} book @param {BibleRef} ref @returns {BibleParagraph[]} */
export function paragraphsOf(book, { chapter, fromVerse = 1, toVerse = Infinity }) {
    let verse = 0;
    /** @type {BibleParagraph[]} */
    const found = [];
    /** @type {BibleParagraph[]} A heading belongs to the verse after it */
    let headings = [];
    for (const paragraph of book.chapters.find(({ n }) => n === chapter)?.paragraphs ?? []) {
        if (paragraph.kind === 'heading') {
            headings.push(paragraph);
            continue;
        }
        const verses = paragraph.verses.filter(({ v }) => {
            verse = Number(v) || verse;
            // What stands before the first verse belongs to it
            return Math.max(verse, 1) >= fromVerse && verse <= toVerse;
        });
        if (verses.length > 0) found.push(...(verses[0] === paragraph.verses[0] ? headings : []), { ...paragraph, verses });
        headings = [];
    }
    return found;
}

/** The words with the numbers of the verses, "[1] In the beginning…", and an empty line between paragraphs. Headings are not read. @param {readonly BibleParagraph[]} paragraphs */
export const plainText = (paragraphs) => paragraphs.filter(({ kind }) => kind !== 'heading')
    .map(({ verses }) => verses.map(({ v, t }) => (v ? `[${v}] ${t}` : t)).join(' ').replace(/\s+/g, ' ').trim()).join('\n\n');

/** The chapters that were read are saved under these names, so a name must stay as it is. @type {Readonly<Record<string, { en?: string, es?: string }>>} */
const NAME_ABOVE_TEXT = { SNG: { en: 'Song Of Solomon', es: 'Cantares' } };
const WITHOUT_WORD = ['PSA', 'PRO'];

/** "Genesis 1", "Proverbs 1:1-7". With `word`, "Genesis Chapter 1". @param {BibleRef} ref @param {'en' | 'es'} language */
export function titleOf({ book, chapter, fromVerse, toVerse }, language, word = false) {
    const name = NAME_ABOVE_TEXT[book]?.[language] ?? bookOf(book)[language];
    const between = word && !WITHOUT_WORD.includes(book) ? (language === 'es' ? ' Capítulo ' : ' Chapter ') : ' ';
    const verses = toVerse === undefined ? (fromVerse === undefined ? '' : `:${fromVerse}-`) : `:${fromVerse ?? 1}${toVerse === (fromVerse ?? 1) ? '' : `-${toVerse}`}`;
    return `${name}${between}${chapter}${verses}`;
}
