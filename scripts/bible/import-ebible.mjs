/**
 * Turns the Bible editions of eBible.org into the files of the app: public/bible/v1. How to use it: scripts/bible/README.md
 *
 *   node scripts/bible/import-ebible.mjs <folder with the editions>
 *
 * It downloads nothing and changes no word. A mark that it does not know stops it, so that nothing is lost unseen.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BIBLE_BOOKS } from '../../src/utils/bibleBooks.js';

const OUT = 'public/bible/v1';
const EDITIONS = {
    en: { id: 'eng-web-c', name: 'World English Bible (Catholic)', url: 'https://ebible.org/details.php?id=eng-web-c' },
    es: { id: 'spabll', name: 'Santa Biblia libre Latinoamericano', url: 'https://ebible.org/details.php?id=spabll' },
};
/** The Greek forms have the Catholic additions to Esther and Daniel. */
const SOURCE_CODE = { EST: 'ESG', DAN: 'DAG' };

const PROSE = ['p', 'm', 'mi', 'pi1', 'nb', 'li1'];
const HEADING = ['d', 's1', 'sp'];
/** Not part of the text: "BOOK 1" in the Psalms, and a line of dashes. */
const LEFT_OUT = ['ms1', 'pc'];
const INLINE = ['wj', 'qs', 'bk', 'wh', 'w'];

/** The words, without the numbers of a dictionary, footnotes and cross-references. */
function withoutMarks(usfm) {
    const text = usfm
        .replace(/\\\+?w ([^|\\]*)(?:\|[^\\]*)?\\\+?w\*/g, '$1')
        .replace(/\\\+?([a-z]+)(\*| )/g, (mark, name) => (INLINE.includes(name) ? '' : mark));
    const isLetter = (at) => /\p{L}/u.test(text[at] ?? '');
    // A note that stands between two words takes the place of the space
    return text.replace(/\\([fx]) [^]*?\\\1\*/g, (note, _, at) => (isLetter(at - 1) && isLetter(at + note.length) ? ' ' : ''));
}

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();

function chaptersOf(usfm, about) {
    const chapters = [];
    let paragraph = null;
    let verse = '';
    const begin = (kind) => {
        paragraph = { kind, verses: [] };
        chapters.at(-1).paragraphs.push(paragraph);
    };
    /** `line` is how a line of poetry begins, or '' in the middle of one. */
    const add = (text, line) => {
        const words = oneLine(text);
        if (!words) return;
        const last = paragraph.verses.at(-1);
        // A verse that goes on in another paragraph has no number there
        if (last && (paragraph.kind === 'heading' || last.of === verse)) last.t += (line || ' ') + words;
        else paragraph.verses.push({ v: chapters.at(-1).seen.has(verse) ? '' : verse, t: line + words, of: verse });
        if (paragraph.kind !== 'heading') chapters.at(-1).seen.add(verse);
    };

    const marked = withoutMarks(usfm.slice(usfm.search(/\\c 1\b/)));
    for (const [, name, content] of marked.matchAll(/\\([a-z]+\d*)\b ?([^\\]*)/g)) {
        if (name === 'c') {
            chapters.push({ n: parseInt(content), paragraphs: [], seen: new Set() });
            verse = '';
            paragraph = null;
        } else if (name === 'v') {
            const [, number, text] = content.match(/^(\S+)\s*([^]*)$/);
            verse = number;
            add(text, paragraph.line ?? '');
            paragraph.line = '';
        } else if (PROSE.includes(name)) {
            begin('prose');
            add(content, '');
        } else if (/^q[1-3]$/.test(name)) {
            const isFirst = paragraph?.kind !== 'poetry';
            if (isFirst) begin('poetry');
            const line = (isFirst || !paragraph.verses.length ? '' : '\n') + (name === 'q1' ? '' : '\t');
            // The line may begin with the number of the next verse
            if (oneLine(content)) add(content, line);
            else paragraph.line = line;
        } else if (name === 'b') {
            paragraph = null;
        } else if (HEADING.includes(name)) {
            begin('heading');
            add(content, '');
            paragraph = null;
        } else if (!LEFT_OUT.includes(name)) throw new Error(`${about}: the mark \\${name} is not known`);
    }
    return chapters.map(({ n, paragraphs }) => ({
        n,
        paragraphs: paragraphs.filter(({ verses }) => verses.length > 0)
            .map(({ kind, verses }) => ({ kind, verses: verses.map(({ v, t }) => ({ v: kind === 'heading' ? '' : v, t })) })),
    }));
}

const root = process.argv[2];
if (!root) throw new Error('Where are the editions? See scripts/bible/README.md');

for (const [language, { id, name, url }] of Object.entries(EDITIONS)) {
    const folder = join(root, id, 'usfm');
    const files = readdirSync(folder);
    const date = readFileSync(join(folder, 'copr.htm'), 'utf8').match(/source files dated (\d+ \w+ \d{4})/)[1];
    const out = join(OUT, language);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });

    const books = BIBLE_BOOKS.map((book) => {
        const file = files.find((one) => one.endsWith(`-${SOURCE_CODE[book.id] ?? book.id}${id}.usfm`));
        if (!file) throw new Error(`${id} has no ${book.id}`);
        const chapters = chaptersOf(readFileSync(join(folder, file), 'utf8').replace(/^\uFEFF/, ''), `${id} ${book.id}`);
        if (chapters.length !== book.chapters) throw new Error(`${id} ${book.id} has ${chapters.length} chapters, not ${book.chapters}`);
        const json = JSON.stringify({ id: book.id, name: book[language], chapters });
        writeFileSync(join(out, `${book.id}.json`), json);
        return { id: book.id, name: book[language], chapters: chapters.length, bytes: Buffer.byteLength(json) };
    });
    writeFileSync(join(out, 'index.json'), `${JSON.stringify({
        edition: id, name, url, date: new Date(`${date} UTC`).toISOString().slice(0, 10),
        sha256: createHash('sha256').update(readFileSync(join(root, id, `${id}_usfm.zip`))).digest('hex'),
        bytes: books.reduce((sum, { bytes }) => sum + bytes, 0), books,
    }, null, 1)}\n`);
    console.log(language, id, date, books.length, 'books', books.reduce((sum, { bytes }) => sum + bytes, 0), 'bytes');
}
