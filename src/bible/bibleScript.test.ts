import { describe, expect, it } from 'vitest';
import type { Language } from '../types';
import type { BibleReading } from '../utils/bibleReadings';
import { scriptOf } from './bibleScript';
import { countWords, minutesFor } from './readingTime';

const reading = (title: string, ...chapters: [title: string, text: string][]): BibleReading =>
    ({ status: 'ok', title, citation: title, chapters: chapters.map(([title, text]) => ({ title, text, paragraphs: [] })) });
const GENESIS = reading('First Reading', ['Genesis 1', '[1] One.\n\n[2] Two.'], ['Genesis 2', '[1] Three.']);
const PSALM = reading('Psalms & Proverbs', ['Psalms 19', '[1] Four.']);
const MISSING: BibleReading = { status: 'failed', title: 'Psalms & Proverbs', citation: 'Psalm 19' };

const said = ({ readings = [GENESIS, PSALM], read = [], heard = {}, chapters, language = 'en' }:
    { readings?: BibleReading[]; read?: string[]; heard?: Record<string, number>; chapters?: string[]; language?: Language } = {}) =>
    scriptOf({ plan: 'first', day: 1, period: 'Early World', language, readings, chapters, isRead: (title) => read.includes(title), placeOf: (title) => heard[title] ?? -1 })
        .map(({ text }) => text.trim()).filter(Boolean);
const BLESSING = expect.stringMatching(/^The reading is now complete\. May God bless you/);

describe('what the voice says', () => {
    it('the whole day, with the names before each text, and the blessing', () => {
        expect(said()).toEqual(['Day 1. Time Period: Early World.', 'First Reading', 'Genesis, 1', 'One.', 'Two.', 'Genesis, 2', 'Three.', 'Psalms & Proverbs', 'Psalms, 19', 'Four.', BLESSING]);
    });

    it('goes on in the middle of a chapter, without the names before it', () => {
        expect(said({ heard: { 'Genesis 1': 0 } }).slice(0, 3)).toEqual(['Two.', 'Genesis, 2', 'Three.']);
    });

    it('leaves out what was read, and reads all of it again when everything was read', () => {
        expect(said({ read: ['Genesis 1', 'Psalms 19'] })).toEqual(['Day 1. Time Period: Early World.', 'First Reading', 'Genesis, 2', 'Three.', BLESSING]);
        expect(said({ read: ['Genesis 1', 'Genesis 2', 'Psalms 19'] })).toHaveLength(11);
    });

    it('one chapter alone is always read, and the blessing only comes when the day is then complete', () => {
        expect(said({ chapters: ['Genesis 2'], read: ['Genesis 2'] })).toEqual(['First Reading', 'Genesis, 2', 'Three.']);
        expect(said({ chapters: ['Genesis 2'], read: ['Genesis 1', 'Psalms 19'] }).at(-1)).toEqual(BLESSING);
        expect(said({ chapters: ['Genesis 2'], read: ['Genesis 1', 'Genesis 2', 'Psalms 19'] }).at(-1), 'it was complete before').toBe('Three.');
    });

    it('no blessing when something of the day is missing, and nothing when there is no text', () => {
        expect(said({ readings: [GENESIS, MISSING] }).at(-1)).toBe('Three.');
        expect(said({ readings: [MISSING] })).toEqual([]);
        expect(said({ chapters: ['Exodus 1'] })).toEqual([]);
    });

    it('Spanish', () => {
        expect(said({ language: 'es', readings: [reading('Primera Lectura', ['Génesis 1', '[1] Uno.'])] }))
            .toEqual([expect.stringMatching(/^Día 1\. Etapa: /), 'Primera Lectura', 'Génesis, 1', 'Uno.', expect.stringMatching(/Que Dios te bendiga/)]);
    });
});

describe('how long it takes', () => {
    it('counts words, not numbers of verses or signs alone', () => {
        expect(countWords('Yahweh’s word — “it is good.”')).toBe(5);
        expect(countWords(' … ')).toBe(0);
    });

    it('150 words a minute at the ordinary speed, and a slower voice takes longer', () => {
        expect(minutesFor(1500, 0.85)).toBe(10);
        expect(minutesFor(1500, 0.425)).toBe(20);
        expect(minutesFor(20, 0.85)).toBe(1);
        expect(minutesFor(0, 0.85)).toBe(0);
    });
});
