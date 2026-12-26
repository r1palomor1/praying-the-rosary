/**
 * How the prayers are cut into recorded clips. The recording and the player cut
 * them with the same function, so each always knows what the other one means.
 */
import { mysterySets } from '../data/mysteries';
import { dailyDevotions } from '../data/devotions';
import { completionWords, fruitPhrase, openRosaryScript, openSacredScript, rosaryIntro } from '../engine/rosaryScript';
import type { Phrase } from '../engine/prayerSession';
import type { Language } from '../types';
import { splitAfter } from '../utils/splitAfter';

export interface Clip {
    text: string;
    /** Where it begins in what is said. */
    startsAt: number;
}

/** The end of a sentence, when another one begins after it. "¡oh llena de gracia!, el Señor…" goes on. */
const AFTER_A_SENTENCE = /([.!?]["”»]?)\s+(?=["“«¡¿]?\p{Lu})/gu;
const AFTER_A_PART = /([;:])\s+/gu;

/** A sentence that is longer than this is also cut at its semicolons. */
const LONG = 220;
/** "Amen." alone does not sound like the end of a prayer. */
const TOO_SHORT = 8;

/** Puts pieces together again as long as they stay shorter than `most`. */
function inPieces(text: string, most: number): string[] {
    const pieces: string[] = [];
    for (const part of splitAfter(text, AFTER_A_PART)) {
        const last = pieces.at(-1);
        if (last !== undefined && last.length + part.length < most) pieces[pieces.length - 1] = `${last} ${part}`;
        else pieces.push(part);
    }
    return pieces;
}

/** The clips of which one phrase is made, in order. */
export function clipsOf({ text, say }: Pick<Phrase, 'text' | 'say'>): Clip[] {
    const said = say ?? text;
    const pieces: string[] = [];
    for (const sentence of splitAfter(said.trim(), AFTER_A_SENTENCE)) {
        if (sentence.length < TOO_SHORT && pieces.length > 0) pieces[pieces.length - 1] += ` ${sentence}`;
        else pieces.push(...(sentence.length > LONG ? inPieces(sentence, LONG) : [sentence]));
    }

    let from = 0;
    return pieces.map((piece) => {
        const startsAt = said.indexOf(piece, from);
        from = startsAt + piece.length;
        return { text: piece, startsAt };
    });
}

export interface RecordedClip {
    voice: Phrase['voice'];
    text: string;
    /** Its short lines are said at another speed than the prayers. */
    isLitany?: boolean;
}

/** Every clip that a Rosary or the Sacred Prayers can need, each of them once. */
export function allClips(language: Language): RecordedClip[] {
    const clips = new Map<string, RecordedClip>();
    const add = (phrases: Phrase[]) => {
        for (const phrase of phrases) {
            for (const { text } of clipsOf(phrase)) clips.set(`${phrase.voice}|${text}`, { voice: phrase.voice, text, isLitany: phrase.row !== undefined });
        }
    };
    const scripts = [...mysterySets.map(({ type }) => openRosaryScript(type, language, 'full')), openSacredScript(language)];
    for (const script of scripts) {
        // The last step is the completion screen. In its place the blessing is said.
        for (let step = 0; step < script.totalSteps - 1; step++) add(script.phrases(step));
        add([{ id: 'blessing', text: script.blessing, voice: 'female' }]);
    }
    add(mysterySets.map(({ type }) => completionWords(type, language).phrase));
    for (const { fruit } of mysterySets.flatMap(({ mysteries }) => mysteries)) {
        if (fruit) add([fruitPhrase(fruit[language], language)]);
    }
    for (const { type } of mysterySets) add(dailyDevotions.map((devotion) => rosaryIntro(type, language, devotion).phrase));
    return [...clips.values()];
}
