import type { EnglishWords } from './english';
import { createGuesser, type Guesser } from './guessWord';

/** What is in public/voices/v1/english.json. scripts/voices/english.mjs makes it. */
export interface EnglishWordsFile {
    /** A word and its sounds in each line. */
    words: string;
    guesser: Guesser;
}

export function createEnglishWords({ words, guesser }: EnglishWordsFile): EnglishWords {
    const known = new Map(words.split('\n').map((line): [string, string] => {
        const at = line.indexOf(' ');
        return [line.slice(0, at), line.slice(at + 1)];
    }));
    const guess = createGuesser(guesser);
    return {
        find: (word) => known.get(word),
        guess: (word) => {
            const sounds = guess(word);
            known.set(word, sounds);
            return sounds;
        },
    };
}
