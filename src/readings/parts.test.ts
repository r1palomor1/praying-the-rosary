import { describe, expect, it } from 'vitest';
import type { DayOfReadings } from '../services/massReadings';
import { loadedDayOf, partsOf, splitCitation } from './parts';

const reading = (title: string, citation = 'Test 1:1', text = 'Invented.') => ({ title, citation, text });
const WEEKDAY: DayOfReadings = { readings: [reading('Reading I'), reading('Responsorial Psalm'), reading('Alleluia'), reading('Gospel')] };
const SUNDAY: DayOfReadings = { readings: [reading('Reading I'), reading('Responsorial Psalm'), reading('Reading II'), reading('Alleluia'), reading('Gospel')] };
const without = (day: DayOfReadings, title: string, fromOurBible: 'all' | 'psalm'): DayOfReadings => ({ readings: day.readings.filter((one) => one.title !== title), fromOurBible });
const idOf = (day: DayOfReadings, title: string) => partsOf(day, null, 'en').find((part) => part.title === title)?.id;

describe('the parts of a day', () => {
    it('are counted as in the official text', () => {
        expect(partsOf(WEEKDAY, null, 'en').map(({ id }) => id)).toEqual(['usccb-0', 'usccb-1', 'usccb-2', 'usccb-3']);
    });

    it.each([['weekday', WEEKDAY], ['Sunday', SUNDAY]])('a %s without an Alleluia: what was read stays read when the official text comes back', (_, official) => {
        for (const source of ['all', 'psalm'] as const) for (const title of ['First Reading', 'Responsorial Psalm', 'Second Reading', 'Gospel']) {
            expect(idOf(without(official, 'Alleluia', source), title), title).toBe(idOf(official, title));
        }
    });

    it('a source of its own without an Alleluia (Evangelizo): the Gospel read the day before stays read', () => {
        for (const official of [WEEKDAY, SUNDAY]) expect(idOf({ readings: without(official, 'Alleluia', 'all').readings }, 'Gospel')).toBe(idOf(official, 'Gospel'));
    });

    it('have the words of the Popes at the end, and know the Gospel', () => {
        const parts = partsOf(WEEKDAY, { title: 'The Words of the Popes', content: 'Invented words.' }, 'en');
        expect(parts.at(-1)).toMatchObject({ id: 'reflection', title: 'The Words of the Popes', text: 'Invented words.' });
        expect(parts.filter(({ isGospel }) => isGospel).map(({ title }) => title)).toEqual(['Gospel']);
        expect(partsOf({ readings: [reading('Lectura'), reading('Evangelio')] }, null, 'es')[1].isGospel).toBe(true);
    });

    it('bring the readings that can be read in their place', () => {
        const day: DayOfReadings = { readings: [reading('Reading I')], v2: { source: { name: '', url: '', copyright: '' }, readings: [{ alternatives: [{ citation: 'Test 2:2', text: 'Other.' }] }] } };
        expect(partsOf(day, null, 'en')[0].alternatives).toEqual([{ citation: 'Test 2:2', text: 'Other.' }]);
    });

    it('a day is not complete while one of its texts is missing', () => {
        const parts = partsOf({ readings: [reading('Reading I'), reading('Gospel', 'Test 2:2', ' ')] }, { title: 'x', content: 'y' }, 'en');
        expect(loadedDayOf('2027-01-12', parts)).toEqual({ date: '2027-01-12', readingIds: ['usccb-0', 'usccb-1'], hasReflection: true });
    });
});

describe('a citation in two pieces', () => {
    it.each([
        ['1 John 2:18-21', '1 John', '2:18-21'], ['Acts 6:8-10; 7:54-59', 'Acts', '6:8-10; 7:54-59'], ['Cfr. Lucas 1:28', 'Cfr. Lucas', '1:28'],
        ['Cantar de los Cantares 2:8-14', 'Cantar de los Cantares', '2:8-14'], ['Psalm 96', 'Psalm', '96'], ['2nd book of Samuel 7:1-5, 8b-12', '2nd book of Samuel', '7:1-5, 8b-12'], ['Salmo 67 (66):2-3, 5', 'Salmo', '67 (66):2-3, 5'], ['Jude 17, 20b-25', 'Jude', '17, 20b-25'], ['Invented', 'Invented', ''],
    ])('%s', (citation, book, place) => expect(splitCitation(citation)).toEqual([book, place]));
});
