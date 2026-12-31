/**
 * The Bible of the app. A book comes from the device, or else from the address of the app; then it stays on the device.
 * Which editions these are, and how a book is written down: scripts/bible/README.md
 */
import type { Language } from '../types';
import { BIBLE_BOOKS } from '../utils/bibleBooks';
import { paragraphsOf, plainText, titleOf, type BibleBookText, type BibleParagraph } from '../utils/biblePassage';
import { parseCitation, type BibleRef } from '../utils/bibleRefs';
import { fetchKept, openStore, withLimit } from './keptFiles';
import { createOfflineFiles } from './offlineFiles';

/** With new texts, use a new number here and in BIBLE_CACHE: the old ones are kept on devices. */
const FOLDER = '/bible/v1';
export const BIBLE_CACHE = 'bible-v1';
const TIME_LIMIT_MS = 20_000;
const KEPT_IN_MEMORY = 6;

/** One chapter of a passage, or some verses of it. */
export interface BibleChapter {
    /** "Genesis 1", in the language of the text. What was read is saved under it. */
    title: string;
    paragraphs: BibleParagraph[];
}

/** `unknown`: no such place in the Bible. `not-loaded`: the book is not on the device and could not be fetched. */
export class BibleTextError extends Error {
    readonly reason: 'unknown' | 'not-loaded';
    constructor(reason: 'unknown' | 'not-loaded', message: string, cause?: unknown) {
        super(message, { cause });
        this.reason = reason;
    }
}

const addressOf = (book: string, language: Language) => `${FOLDER}/${language}/${book}.json`;

const fetchBook = (url: string) => withLimit(TIME_LIMIT_MS, async (signal): Promise<BibleBookText> => {
    const response = await fetchKept(BIBLE_CACHE, url, signal);
    try {
        const book = (await response.json()) as BibleBookText;
        if (!Array.isArray(book.chapters)) throw new Error(`No book at ${url}`);
        return book;
    } catch (error) {
        // A damaged file must not stay
        await (await openStore(BIBLE_CACHE))?.delete(url);
        throw error;
    }
});

/** The books that were used last. */
const books = new Map<string, Promise<BibleBookText>>();

function openBook(id: string, language: Language): Promise<BibleBookText> {
    const url = addressOf(id, language);
    const book = books.get(url) ?? fetchBook(url);
    // The one that was used last goes to the end; the first ones are given up
    books.delete(url);
    books.set(url, book);
    book.catch(() => { if (books.get(url) === book) books.delete(url); });
    if (books.size > KEPT_IN_MEMORY) books.delete([...books.keys()][0]);
    return book;
}

/** All of what a citation of the plan asks for, or a BibleTextError. */
export const getPassage = (citation: string, language: Language): Promise<BibleChapter[]> => getPassageOf(parseCitation(citation), citation, language);

/** The same for a citation that was already read. `citation` is only for the message. */
export async function getPassageOf(refs: readonly BibleRef[], citation: string, language: Language): Promise<BibleChapter[]> {
    if (refs.length === 0) throw new BibleTextError('unknown', `There is no "${citation}"`);
    return Promise.all(refs.map(async (ref) => {
        const book = await openBook(ref.book, language).catch((error) => {
            throw new BibleTextError('not-loaded', `${ref.book} could not be loaded`, error);
        });
        const paragraphs = paragraphsOf(book, ref);
        if (!plainText(paragraphs)) throw new BibleTextError('unknown', `There is no text for "${citation}"`);
        return { title: titleOf(ref, language), paragraphs };
    }));
}

/** Puts the books of these citations on the device, one after the other. What fails is fetched when it is needed. */
export const keepBooksOf = (citations: readonly string[], language: Language): Promise<void> =>
    keepBooks(citations.flatMap(parseCitation).map(({ book }) => book), language);

export async function keepBooks(ids: readonly string[], language: Language): Promise<void> {
    if (!(await openStore(BIBLE_CACHE))) return;
    for (const id of new Set(ids)) {
        try {
            await withLimit(TIME_LIMIT_MS, (signal) => fetchKept(BIBLE_CACHE, addressOf(id, language), signal));
        } catch {
            return;
        }
    }
}

/** "Download the whole Bible" */
export const offlineBible = createOfflineFiles(BIBLE_CACHE, ['en', 'es'], async (language) => {
    try {
        const { bytes } = await withLimit(TIME_LIMIT_MS, async (signal): Promise<{ bytes: number }> => (await fetch(`${FOLDER}/${language}/index.json`, { signal })).json());
        return { urls: BIBLE_BOOKS.map(({ id }) => addressOf(id, language)), bytes };
    } catch (error) {
        console.warn('The list of the Bible could not be read:', error);
        return null;
    }
});
