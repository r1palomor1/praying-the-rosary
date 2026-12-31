/** From a written sentence to the numbers of the signs that a voice reads. */
import type { Language } from '../types';
import { english, type EnglishWords } from './english';
import { spanish, type Accent } from './spanish';

/** What is known about one voice, from public/voices/v1/list.json. */
export interface VoiceSigns {
    /** Each sign the voice has learned, with its number. A sign can have two letters. */
    signs: Record<string, number>;
    /** Marks that it has not learned, and what it reads instead. */
    marks: Record<string, string>;
    accent?: Accent;
}

const START = '^';
const END = '$';
const BETWEEN = '_';

/** Other marks that ask for the same pause. */
const evenMarks = (text: string) => text
    .replace(/[“”"«»¿¡*_#[\]{}<>|\\]/g, '')
    .replace(/…|\.{2,}/g, '.')
    .replace(/\s*[()]\s*|\s*[—–]\s*|\s-+\s/g, ', ')
    .replace(/,\s*(?=[.,;:!?])/g, '')
    .replace(/^[\s.,;:!?]+/, '')
    .trim();

/** The sounds of a sentence, with its marks: the voice pauses at them. */
export function soundsOf(sentence: string, language: Language, words: EnglishWords | null, { marks, accent = 'mexico' }: Pick<VoiceSigns, 'marks' | 'accent'>): string {
    const say = (piece: string) => (language === 'es' ? spanish(piece, accent) : english(piece, words!));
    const said = evenMarks(sentence).split(/([.,;:!?]+)/).map((piece, index) => (index % 2 ? marks[piece[0]] ?? piece[0] : say(piece)));
    // A mark with nothing before it is only a second pause
    const kept: string[] = [];
    for (let index = 0; index < said.length; index += 2) if (said[index]) kept.push(said[index] + (said[index + 1] ?? '.'));
    return kept.join(' ');
}

/** Without a sound there is nothing to say, for example for "—". */
export function signsOf(sounds: string, { signs }: Pick<VoiceSigns, 'signs'>): number[] {
    const letters = [...sounds.normalize('NFD')];
    const numbers = [signs[START], signs[BETWEEN]];
    for (let at = 0; at < letters.length; at++) {
        const two = letters[at] + (letters[at + 1] ?? '');
        const sign = signs[two] ?? signs[letters[at]];
        if (signs[two] !== undefined) at++;
        if (sign !== undefined) numbers.push(sign, signs[BETWEEN]);
    }
    return [...numbers, signs[END]];
}
