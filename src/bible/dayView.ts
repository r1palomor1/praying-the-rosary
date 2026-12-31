/** What the page of a day shows about its readings. */
import type { Language } from '../types';
import { getChapterChunks, placeIn } from '../utils/bibleParser';
import { chaptersOf, type BibleReading, type ChapterText } from '../utils/bibleReadings';
import { countWords } from './readingTime';

/** "1 Samuel 3" is chapter 3 of "1 Samuel", "Luke 22:1-38" some verses of "Luke". */
const partsOfTitle = (title: string): [book: string, place: string] => {
    const [, book, place] = /^(.*\S)\s+(\d\S*)$/.exec(title) ?? [];
    return book ? [book, place] : [title, ''];
};

export function chapterLabel(title: string, language: Language): string {
    const [book, place] = partsOfTitle(title);
    if (!place || place.includes(':')) return place || title;
    if (/^(Psalms|Salmos)$/.test(book)) return `${language === 'es' ? 'Salmo' : 'Psalm'} ${place}`;
    return `${language === 'es' ? 'Capítulo' : 'Chapter'} ${place}`;
}

/** The chapters of a reading under the names of their books. */
export function booksOf(chapters: readonly ChapterText[]): { book: string; chapters: ChapterText[] }[] {
    const books: { book: string; chapters: ChapterText[] }[] = [];
    for (const chapter of chapters) {
        const [book] = partsOfTitle(chapter.title);
        if (books.at(-1)?.book !== book) books.push({ book, chapters: [] });
        books.at(-1)!.chapters.push(chapter);
    }
    return books;
}

const words = ({ text }: ChapterText) => countWords(text.replace(/\[\d+\]/g, ''));

export const wordsOf = (readings: readonly BibleReading[]): number => readings.flatMap(chaptersOf).reduce((sum, chapter) => sum + words(chapter), 0);

/** What of it was not read yet. `placeOf` gives the last part that was heard, or -1. */
export function wordsToRead(readings: readonly BibleReading[], isRead: (title: string) => boolean, placeOf: (title: string) => number): number {
    return readings.flatMap(chaptersOf).filter(({ title }) => !isRead(title)).reduce((sum, chapter) => {
        const heard = placeIn(chapter.text, placeOf(chapter.title));
        return sum + (heard < 0 ? words(chapter) : getChapterChunks(chapter.text).slice(heard + 1).reduce((rest, part) => rest + countWords(part), 0));
    }, 0);
}
