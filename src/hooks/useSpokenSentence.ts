import { useEffect, useState } from 'react';
import type { Phrase } from '../engine/prayerSession';
import { getSentences, sentencesBetween } from '../utils/sentences';

/** Phones do not tell which word is being said, so this is an estimate. */
const WORDS_PER_SECOND = 3.0 * 0.85;

const countWords = (text: string) => text.trim().split(/\s+/).length;

/**
 * Which sentence of the text on screen is being said, or -1. `spokenFirst` is what
 * the voice says before that text. `key` changes when another phrase begins.
 */
export function useSpokenSentence(isSpeaking: boolean, key: string, text: string, phrase: Phrase | undefined, spokenFirst: string): number {
    const [spoken, setSpoken] = useState({ key: '', index: -1 });
    const from = isSpeaking ? phrase?.startsAt : undefined;
    const to = from === undefined ? 0 : from + (phrase?.text.length ?? 0);

    useEffect(() => {
        if (from === undefined) return;
        const { first, last } = sentencesBetween(text, from, to);
        let after = spokenFirst ? countWords(spokenFirst) / WORDS_PER_SECOND : 0;
        const timers = getSentences(text).slice(first, last + 1).map((sentence, index) => {
            const timer = setTimeout(() => setSpoken({ key, index: first + index }), after * 1000);
            after += countWords(sentence) / WORDS_PER_SECOND;
            return timer;
        });
        return () => timers.forEach((timer) => clearTimeout(timer));
    }, [key, text, from, to, spokenFirst]);

    return from !== undefined && spoken.key === key ? spoken.index : -1;
}
