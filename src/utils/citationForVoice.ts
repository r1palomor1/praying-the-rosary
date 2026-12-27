import { bookNamed } from './bibleBooks.js';

const WORDS = {
    en: { verse: 'verse', verses: 'verses', to: 'to', and: 'and', chapter: 'chapter', toChapter: 'to chapter' },
    es: { verse: 'versículo', verses: 'versículos', to: 'al', and: 'y', chapter: 'capítulo', toChapter: 'al capítulo' },
};
type Words = typeof WORDS.en;

/** "7:54-59", "8b-12", "3cd" or "5-2:2". The letters are parts of a verse, and are not said. */
const VERSES = /^(?:(\d+):)?(\d+)[a-z]{0,4}(?:-(?:(\d+):)?(\d+)[a-z]{0,4})?$/;

/** "a", "a, and b", "a, b, and c" */
const list = (parts: string[], and: string) => parts.map((part, index) => (index > 0 && index === parts.length - 1 ? `${and} ${part}` : part)).join(', ');

/** The numbers in the American way: "1, 5-2, 2" is "1:5-2:2", and "7, 1-5. 8" is "7:1-5, 8". */
function withColons(numbers: string, hasOneChapter: boolean): string {
    const commas = numbers.replace(/\s*\.\s*/g, ', ');
    if (hasOneChapter || numbers.includes(':')) return commas;
    return commas.replace(/^(\d+)\s*,\s*/, '$1:')
        // An end before the beginning is no verse, but the next chapter
        .replace(/^(\d+:(\d+)[a-z]*-)(\d+)\s*,\s*(?=\d)/, (all, start, first, end) => (Number(end) < Number(first) ? `${start}${end}:` : all));
}

function sayNumbers(written: string, hasOneChapter: boolean, isFirst: boolean, words: Words): string | null {
    const numbers = withColons(written, hasOneChapter);
    if (!hasOneChapter && /^\d+$/.test(numbers)) return isFirst ? numbers : `${words.chapter} ${numbers}`;

    const chapters: { chapter?: string; ranges: { from: number; to: number; endChapter?: string }[] }[] = hasOneChapter ? [{ ranges: [] }] : [];
    for (const piece of numbers.split(/\s*,\s*|\s+(?:and|y|&)\s+/)) {
        const match = piece.match(VERSES);
        if (!match) return null;
        const [, chapter, first, endChapter, last] = match;
        if (chapter) chapters.push({ chapter, ranges: [] });
        const ranges = chapters.at(-1)?.ranges;
        if (!ranges) return null;
        const [from, to, before] = [Number(first), Number(last ?? first), ranges.at(-1)];
        // "1-2a, 2b-3" is heard as one piece
        if (before && !before.endChapter && !endChapter && from >= before.from && from <= before.to + 1) before.to = Math.max(before.to, to);
        else ranges.push({ from, to, endChapter });
    }

    return list(chapters.map(({ chapter, ranges }, index) => {
        const isOne = ranges.length === 1 && (ranges[0].from === ranges[0].to || ranges[0].endChapter !== undefined);
        const verses = list(ranges.map(({ from, to, endChapter }) => (endChapter ? `${from}, ${words.toChapter} ${endChapter}, ${words.verse} ${to}` : from === to ? `${from}` : `${from} ${words.to} ${to}`)), words.and);
        const name = chapter && (isFirst && index === 0 ? chapter : `${words.chapter} ${chapter}`);
        return [name, `${isOne ? words.verse : words.verses} ${verses}`].filter(Boolean).join(', ');
    }), words.and);
}

/** An abbreviation is said as the whole name. Every other name stays as the source writes it. */
function sayName(name: string, language: 'en' | 'es'): string {
    const book = bookNamed(name.replace(/\./g, ''));
    const letters = name.replace(/[^\p{L}]/gu, '');
    const isWhole = !book || letters.length > 5 || [book.en, book.es, 'Psalm', 'Salmo'].includes(name);
    return isWhole ? name.replace(/\bSt\./g, 'Saint') : book[language];
}

/**
 * Where a reading of the Mass is from, as the voice says it: "Acts 6:8-10; 7:54-59" is "Acts, 6, verses 8 to 10, and
 * chapter 7, verses 54 to 59". The names of the Bible in a Year sound the same: chapterNameForVoice.
 */
export function citationForVoice(citation: string | undefined, language: string): string {
    const written = (citation ?? '').replace(/\s+/g, ' ').trim();
    const spoken = language === 'es' ? 'es' : 'en';
    const words = WORDS[spoken];
    const plain = written
        .replace(/\s*[-\u2010-\u2015]\s*/g, '-')
        .replace(/^(?:cfr?|see|véase)\.? /i, '')
        .replace(/ ?\(\d+\)/g, '') // Psalm 19 (18): the other way to count
        .replace(/(\d[a-z]{0,4}) (?:or|o) .*$/, '$1'); // The shorter form is not what is read

    const said: string[] = [];
    let hasOneChapter = false;
    for (const part of plain.split(/\s*;\s*/)) {
        const [, name, numbers] = part.match(/^((?:[1-3] ?)?\p{L}[\p{L}. ]*?),? (\d.*)$/u) ?? [];
        if (name) hasOneChapter = bookNamed(name.replace(/\./g, ''))?.chapters === 1;
        else if (said.length === 0) return written;
        const verses = sayNumbers(numbers ?? part, hasOneChapter, !!name, words);
        if (verses === null) return written;
        said.push(name ? `${sayName(name, spoken)}, ${verses}` : verses);
    }
    return list(said, words.and);
}
