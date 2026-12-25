/** Chooses among the voices that this phone or computer has. */
import type { Language, VoiceNames } from '../types';

export type SpeakerRole = 'leader' | 'response';

const REGIONS: Record<Language, string[]> = { en: ['en-US'], es: ['es-MX', 'es-US', 'es-ES'] };

const WOMEN = new Set(['female', 'woman', 'mujer', 'aria', 'dalia', 'elvira', 'helena', 'jenny', 'laura', 'lucia', 'lucía', 'monica', 'mónica', 'paulina', 'sabina', 'samantha', 'victoria', 'zira']);
const MEN = new Set(['male', 'man', 'hombre', 'alex', 'alvaro', 'álvaro', 'daniel', 'david', 'diego', 'fred', 'guy', 'jorge', 'juan', 'mark', 'pablo', 'raul', 'raúl']);
const GOOD = new Set(['natural', 'neural', 'enhanced', 'mejorada', 'premium', 'google']);

/** Whole words, so that "female" is not taken for "male". */
const wordsOf = (name: string) => name.toLowerCase().split(/[^\p{L}]+/u);
/** Android writes es_MX. */
const regionOf = ({ lang }: SpeechSynthesisVoice) => lang.replace('_', '-');

/** The right region counts more than the kind of voice, that more than its quality, and that more than working offline. */
function score(voice: SpeechSynthesisVoice, language: Language, role: SpeakerRole): number {
    const words = wordsOf(voice.name);
    const [wanted, other] = role === 'leader' ? [WOMEN, MEN] : [MEN, WOMEN];
    return (REGIONS[language].includes(regionOf(voice)) ? 16 : 0)
        + (words.some((word) => wanted.has(word)) ? 4 : 0)
        - (words.some((word) => other.has(word)) ? 4 : 0)
        + (words.some((word) => GOOD.has(word)) ? 2 : 0)
        + (voice.localService ? 1 : 0);
}

/** The voices that speak this language, the best one first. */
export function voicesFor(voices: SpeechSynthesisVoice[], language: Language, role: SpeakerRole): SpeechSynthesisVoice[] {
    return voices
        .filter((voice) => regionOf(voice).toLowerCase().split('-')[0] === language)
        .map((voice) => ({ voice, points: score(voice, language, role) }))
        .sort((a, b) => b.points - a.points)
        .map(({ voice }) => voice);
}

/** One voice leads and, when there is another one of the same region, that one answers. */
export function pickVoice(voices: SpeechSynthesisVoice[], language: Language, role: SpeakerRole, chosen: VoiceNames = {}): SpeechSynthesisVoice | null {
    const byName = (of: SpeakerRole) => voicesFor(voices, language, of).find(({ name }) => name === chosen[language]?.[of]);
    const leader = byName('leader') ?? voicesFor(voices, language, 'leader')[0] ?? null;
    if (role === 'leader' || !leader) return leader;
    return byName('response')
        ?? voicesFor(voices, language, 'response').find((voice) => voice.name !== leader.name && regionOf(voice) === regionOf(leader))
        ?? leader;
}
