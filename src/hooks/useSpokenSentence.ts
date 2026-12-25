import { useEffect, useState } from 'react';
import type { Phrase, SpokenPart } from '../engine/prayerSession';
import { getSentences, sentencesBetween } from '../utils/sentences';

/** The voice of the phone does not tell which word is being said, so this is an estimate. */
const WORDS_PER_SECOND = 3.0 * 0.85;

const countWords = (text: string) => text.trim().split(/\s+/).length;

const NOTHING = { first: -1, last: -1 };

/**
 * Which sentences of the text on screen are being said. `key` changes when another phrase begins.
 * `heard`: the part of a recording that is heard now. Then it is exact, at every speed.
 */
export function useSpokenSentence(isSpeaking: boolean, key: string, text: string, phrase: Phrase | undefined, isRecorded: boolean, heard: SpokenPart | null): { first: number; last: number } {
    const [spoken, setSpoken] = useState({ key: '', index: -1 });
    const from = isSpeaking ? phrase?.startsAt : undefined;
    const to = from === undefined ? 0 : from + (phrase?.text.length ?? 0);

    useEffect(() => {
        if (from === undefined || isRecorded) return;
        const { first, last } = sentencesBetween(text, from, to);
        let after = 0;
        const timers = getSentences(text).slice(first, last + 1).map((sentence, index) => {
            const timer = setTimeout(() => setSpoken({ key, index: first + index }), after * 1000);
            after += countWords(sentence) / WORDS_PER_SECOND;
            return timer;
        });
        return () => timers.forEach((timer) => clearTimeout(timer));
    }, [key, text, from, to, isRecorded]);

    if (from === undefined) return NOTHING;
    if (isRecorded) return heard ? sentencesBetween(text, from + heard.from, from + heard.to) : NOTHING;
    return spoken.key === key ? { first: spoken.index, last: spoken.index } : NOTHING;
}
