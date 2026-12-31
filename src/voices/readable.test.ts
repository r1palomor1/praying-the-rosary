import { describe, expect, it } from 'vitest';
import { readable } from './readable';

describe('What a voice cannot read as it stands is written out', () => {
    it.each([
        ['42,360 people', 'forty two thousand three hundred sixty people'],
        ['In 1963, 2002 and 2026', 'In nineteen sixty three, two thousand two and twenty twenty six'],
        ['the 21st day, the 12th, the 40th', 'the twenty first day, the twelfth, the fortieth'],
        ['Pope John XXIII and Leo XIV', 'Pope John the twenty third and Leo the fourteenth'],
        ['Vatican II, chapter IV', 'Vatican two, chapter four'],
        ['King David I love', 'King David I love'],
        ['St. Paul and Mt. Sinai', 'Saint Paul and Mount Sinai'],
        ['John 3:16-18', 'John three sixteen to eighteen'],
        ['at 10:30 and 10:00', "at ten thirty and ten o'clock"],
        ['587 B.C.', 'five hundred eighty seven BC'],
        ['3.5% & $5', 'three point five percent and five dollars'],
        ['1000000', 'one million'],
    ])('in English: %s', (text, said) => expect(readable(text, 'en')).toBe(said));

    it.each([
        // With a comma or a dot between the thousands, whatever the country of the voice
        ['2,172 hijos', 'dos mil ciento setenta y dos hijos'],
        ['1.300 kilos', 'mil trescientos kilos'],
        ['21,000 hombres, 31 días', 'veintiún mil hombres, treinta y un días'],
        ['Juan Pablo II y León XIV', 'Juan Pablo segundo y León catorce'],
        ['Santa Isabel I', 'Santa Isabel primera'],
        ['en el siglo XXI', 'en el siglo veintiuno'],
        ['Sta. Teresa y S. Juan', 'Santa Teresa y San Juan'],
        ['587 a.C.', 'quinientos ochenta y siete antes de Cristo'],
        ['Juan 3:16-18', 'Juan tres dieciséis a dieciocho'],
        ['1º y 2ª', 'primero y segunda'],
        ['100, 101, 500', 'cien, ciento uno, quinientos'],
    ])('in Spanish: %s', (text, said) => expect(readable(text, 'es')).toBe(said));
});
