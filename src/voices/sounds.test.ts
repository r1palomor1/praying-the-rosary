/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { english } from './english';
import { createEnglishWords } from './englishWords';
import { readable } from './readable';
import { signsOf, soundsOf } from './sounds';
import { spanish } from './spanish';
import type { VoiceList } from './voiceList';

const read = (path: string) => JSON.parse(readFileSync(`public/${path}`, 'utf8'));
const list = read('voices/v1/list.json') as VoiceList;
const words = createEnglishWords(read('voices/v1/english.json'));

describe('English', () => {
    it.each([
        ['the father of Abraham', 'ðə fˈɑːðəɹ ɒv ˈeɪbɹəhˌam'],
        ['the apple', 'ðɪ ˈapəl'],
        ['to eat', 'tʊ ˈiːt'],
        ['Reading', 'ɹˈiːdɪŋ'],
    ])('%s', (text, sounds) => expect(english(text, words)).toBe(sounds));

    it.each([
        ['God blessed them', 'blˈɛst'], ['Blessed are the poor', 'blˈɛsɪd'],
        ['he has read the book', 'ɹˈɛd'], ['you can read the book', 'ɹˈiːd'],
        ['they lived in the land', 'lˈɪvd'], ['the lives of the saints', 'lˈaɪvz'],
        ['they bow down', 'bˈaʊ'], ['with his bow and arrows', 'bˈəʊ'],
        ['Job answered', 'dʒˈəʊb'], ['a good job', 'dʒˈɒb'],
    ])('chooses how a word is spoken here: %s', (text, sounds) => expect(english(text, words).split(' ')).toContain(sounds));

    it('says a name that is in no dictionary', () => {
        expect(words.find('zorbamiel')).toBeUndefined();
        expect(english('Zorbamiel', words)).toMatch(/ˈ/);
    });
});

describe('Spanish', () => {
    it('sounds different in Mexico and in Spain', () => {
        expect(spanish('la luz del cielo', 'mexico')).toBe('la lˈus ðel sjˈelo');
        expect(spanish('la luz del cielo', 'spain')).toBe('la lˈuθ ðel θjˈelo');
    });
});

describe('Marks', () => {
    const bare = { marks: {} };
    it('keeps those that the voice pauses at', () => expect(soundsOf('Sí, Señor. ¿Vienes?', 'es', null, bare)).toMatch(/^[^,.?]+, [^,.?]+\. [^,.?]+\?$/));
    it('reads another mark where the voice has not learned one', () => expect(soundsOf('Sí; Señor', 'es', null, { marks: { ';': ',' } })).toContain(','));
    it('turns dashes and brackets into a short pause', () => expect(soundsOf('Dios —el Padre— (Señor) vive…', 'es', null, bare).replace(/[^,.—()…]/g, '')).toBe(',,,.'));
    it('has nothing to say without a word', () => expect(soundsOf('— … !', 'es', null, bare)).toBe(''));
});

describe.each(Object.entries(list.voices))('%s', (_, voice) => {
    const texts = ['PSA', 'GEN', 'ROM'].flatMap((book) => (read(`bible/v1/${voice.language}/${book}.json`) as { chapters: { paragraphs: { verses: { t: string }[] }[] }[] })
        .chapters.slice(0, 12).flatMap(({ paragraphs }) => paragraphs.flatMap(({ verses }) => verses.map(({ t }) => t))));

    it('gets only signs that it knows', () => {
        const unknown = new Set<string>();
        for (const text of texts) {
            const sounds = soundsOf(readable(text, voice.language), voice.language, words, voice).normalize('NFD');
            for (const sign of sounds) if (voice.signs[sign] === undefined) unknown.add(sign);
            expect(sounds, text).toMatch(/\p{L}/u);
        }
        expect([...unknown]).toEqual([]);
    });

    it('starts and ends as it learned it', () => {
        const numbers = signsOf(soundsOf(texts[0], voice.language, words, voice), voice);
        const { signs } = voice;
        expect(numbers.slice(0, 2)).toEqual([signs['^'], signs._]);
        expect(numbers.at(-1)).toBe(signs.$);
        expect(numbers.filter((_, index) => index % 2 && index < numbers.length - 1).every((number) => number === signs._)).toBe(true);
    });
});
