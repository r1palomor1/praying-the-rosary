/** The passages of our own Bible that belong to a question. The AI gets them along, and may quote nothing else. */
import { BIBLE_BOOKS } from '../../../src/utils/bibleBooks.js';
import { paragraphsOf, plainText, titleOf } from '../../../src/utils/biblePassage.js';
import { parseCitation, parseMassCitation } from '../../../src/utils/bibleRefs.js';
import { ownFile } from '../http.js';

/** @typedef {import('../../../src/utils/bibleRefs.js').BibleRef} BibleRef */

/** Together, in letters. That is about one long chapter. */
const MOST_LETTERS = 8_000;
const MOST_PASSAGES = 6;

const escaped = (name) => name.replace(/\./g, '\\.').replace(/ /g, ' ?');
/** Short ones such as "Is" and "Am" are words too. They count only with a chapter and a verse. */
const NAMES = BIBLE_BOOKS.flatMap(({ en, es, others }) => [en, es, ...others]);
const isWord = (name) => name.replace(/\d /, '').length <= 3 || ['Job', 'Mark', 'Acts', 'Song', 'Joel', 'Ruth', 'Daniel', 'Numbers', 'Judges'].includes(name);
const anyOf = (names) => [...new Set(names)].sort((a, b) => b.length - a.length).map(escaped).join('|');
const VERSES = String.raw`\d+[a-z]?(?:\s?[-–]\s?\d+[a-z]?(?::\d+[a-z]?)?)?(?:,\s?\d+[a-z]?(?:\s?[-–]\s?\d+[a-z]?)?(?![:\d]))*`;
/** "John 3:16-18, 20", or as Spanish writes it, "Juan 3, 16-18.20". Or a whole chapter, "Psalm 23". */
const MENTION = new RegExp(String.raw`(?<![\p{L}\d])(?:(${anyOf(NAMES)})\.? (\d{1,3})(?::\s?|,\s)(${VERSES})|(${anyOf(NAMES.filter((name) => !isWord(name)))}) (\d{1,3})(?![\d:]))(?!\p{L})`, 'gu');

/** The places of the Bible that a text names, in its order. What does not exist is left out. @param {string} text @returns {BibleRef[]} */
export function mentionsIn(text) {
    const places = [...text.matchAll(MENTION)].flatMap(([, named, chapter, verses, whole, wholeChapter]) =>
        parseCitation(named ? `${named} ${chapter}:${verses}` : `${whole} ${wholeChapter}`));
    return once(places);
}

const key = ({ book, chapter, fromVerse, toVerse }) => `${book} ${chapter} ${fromVerse} ${toVerse}`;
const once = (refs) => [...new Map(refs.map((ref) => [key(ref), ref])).values()];

/**
 * What the person asks for by name comes first, then the passage of the topic.
 * "First Reading (Genesis 1-2)" has the whole citation between its brackets.
 * @param {{ topic?: string, question?: string, isOfMass?: boolean }} asked
 */
export function passagesFor({ topic = '', question = '', isOfMass = false }) {
    const citation = /\(([^()]+)\)\s*$/.exec(topic)?.[1] ?? topic;
    const ofTopic = (isOfMass ? parseMassCitation : parseCitation)(citation);
    return once([...mentionsIn(question), ...(ofTopic.length > 0 ? ofTopic : mentionsIn(topic))]);
}

/** Cuts after a verse, and says that it goes on. */
function cut(text, letters) {
    if (text.length <= letters) return text;
    const begin = text.slice(0, letters - 2);
    const end = begin.lastIndexOf(' [');
    return `${begin.slice(0, end > 0 ? end : begin.lastIndexOf(' ')).trim()} …`;
}

/**
 * Loads the passages. Without them a question can still be answered, so nothing here fails.
 * @param {readonly BibleRef[]} refs
 * @param {'en' | 'es'} language
 * @param {{ url: string, headers: { get(name: string): string | null } }} request
 * @returns {Promise<{ ref: BibleRef, title: string, text: string }[]>}
 */
export async function openPassages(refs, language, request) {
    const books = new Map();
    const book = (id) => books.get(id) ?? books.set(id, ownFile(`/bible/v1/${language}/${id}.json`, request)).get(id);
    const found = await Promise.all(refs.slice(0, MOST_PASSAGES).map(async (ref) => {
        try {
            return { ref, title: titleOf(ref, language), text: plainText(paragraphsOf(await book(ref.book), ref)) };
        } catch {
            return { ref, title: '', text: '' };
        }
    }));
    const passages = found.filter(({ text }) => text);

    // The short ones come in whole, and the long ones share what is left
    let left = MOST_LETTERS;
    [...passages].sort((a, b) => a.text.length - b.text.length).forEach((passage, index) => {
        passage.text = cut(passage.text, Math.floor(left / (passages.length - index)));
        left -= passage.text.length;
    });
    return passages;
}
