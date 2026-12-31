/**
 * Finished chapters are saved under their name in the language in which they were read: "Genesis 1" or "Génesis 1".
 * They stay so, for the backups and for older versions of the app. Two names are the same chapter when this is equal.
 */
import { bookNamed } from './bibleBooks';

/** "GEN 1", "PSA 119:1-88". A name that is not a place in the Bible stays what it is. */
export function chapterId(title: string): string {
    const [, name, numbers] = /^(.+?)\s+(\d[\d:-]*)$/.exec(title.trim()) ?? [];
    const book = name && bookNamed(name);
    return book ? `${book.id} ${numbers}` : title;
}

export const hasChapter = (titles: readonly string[] | undefined, title: string): boolean => {
    if (!titles || titles.length === 0) return false;
    return titles.includes(title) || titles.some((other) => chapterId(other) === chapterId(title));
};
