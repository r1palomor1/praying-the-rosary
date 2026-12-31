/** Writes out what a voice cannot read as it stands: numbers, short forms and Roman numbers. */
import type { Language } from '../types';

const EN_SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const EN_TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const EN_ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const ES_SMALL = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
const ES_TENS = '   treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ');
const ES_HUNDREDS = ' ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ');
const ES_ORDINAL = ' primero segundo tercero cuarto quinto sexto séptimo octavo noveno décimo'.split(' ');

const joined = (...parts: (string | false)[]) => parts.filter(Boolean).join(' ');

function englishNumber(n: number): string {
    if (n < 20) return EN_SMALL[n];
    if (n < 100) return joined(EN_TENS[Math.floor(n / 10)], n % 10 > 0 && EN_SMALL[n % 10]);
    if (n < 1000) return joined(EN_SMALL[Math.floor(n / 100)], 'hundred', n % 100 > 0 && englishNumber(n % 100));
    const [size, name] = n < 1e6 ? [1e3, 'thousand'] as const : [1e6, 'million'] as const;
    return joined(englishNumber(Math.floor(n / size)), name, n % size > 0 && englishNumber(n % size));
}

function englishYear(year: number): string {
    const rest = year % 100;
    if (Math.floor(year / 1000) === 2 && year % 1000 < 10) return englishNumber(year);
    return joined(englishNumber(Math.floor(year / 100)), rest === 0 ? 'hundred' : joined(rest < 10 && 'oh', englishNumber(rest)));
}

function englishOrdinal(n: number): string {
    const words = englishNumber(n).split(' ');
    const last = words.pop()!;
    return joined(...words, EN_ORDINAL[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`));
}

/** `isBefore`: something is counted, so "uno" loses its o: "veintiún mil", "treinta y un días". */
function spanishNumber(n: number, isBefore = false): string {
    const short = (words: string) => (isBefore ? words.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un') : words);
    if (n < 30) return short(ES_SMALL[n]);
    if (n < 100) return short(joined(ES_TENS[Math.floor(n / 10)], n % 10 > 0 && `y ${ES_SMALL[n % 10]}`));
    if (n === 100) return 'cien';
    if (n < 1000) return joined(ES_HUNDREDS[Math.floor(n / 100)], n % 100 > 0 && spanishNumber(n % 100, isBefore));
    if (n < 1e6) return joined(n >= 2000 && spanishNumber(Math.floor(n / 1000), true), 'mil', n % 1000 > 0 && spanishNumber(n % 1000, isBefore));
    return joined(spanishNumber(Math.floor(n / 1e6), true), n < 2e6 ? 'millón' : 'millones', n % 1e6 > 0 && spanishNumber(n % 1e6, isBefore));
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
const romanNumber = (letters: string) => [...letters].reduce((sum, letter, index) => sum + (ROMAN[letter] < (ROMAN[letters[index + 1]] ?? 0) ? -1 : 1) * ROMAN[letter], 0);
const IS_ROMAN = /^X{0,4}(IX|IV|V?I{0,3})$/;

const LARGEST = 999_999_999;
const digitByDigit = (digits: string, small: string[]) => [...digits].map((digit) => small[Number(digit)]).join(' ');

type Change = [RegExp, string | ((...found: string[]) => string)];

const CHANGES: Record<Language, Change[]> = {
    en: [
        [/\bSt\.(?= ?\p{Lu})/gu, 'Saint'], [/\bSts\.(?= ?\p{Lu})/gu, 'Saints'], [/\bMt\.(?= ?\p{Lu})/gu, 'Mount'], [/\bFr\.(?= ?\p{Lu})/gu, 'Father'], [/\bDr\./g, 'Doctor'], [/\bMr\./g, 'Mister'],
        [/\bMrs\./g, 'Missus'], [/\bvs\./gi, 'versus'], [/\be\.g\.,?/gi, 'for example'], [/\bi\.e\.,?/gi, 'that is'], [/\betc\./gi, 'et cetera'], [/\bcf\./gi, 'see'], [/\bvv?\. ?(?=\d)/g, 'verse '],
        [/\b([ABCDEP])\.\s?([CDEM])\.(\s?[CE]\.)?/gi, (_, a, b, c = '') => `${a}${b}${c.replace(/[\s.]/g, '')}`],
        [/\b(Vatican|War|Chapter|Volume|Part|Book|Section) ([IVX]+)\b/gi, (all, name, roman) => (IS_ROMAN.test(roman) ? `${name} ${englishNumber(romanNumber(roman))}` : all)],
        [/\b(\p{Lu}\p{Ll}+) ([IVX]+)(?![\p{L}'’])/gu, (all, name, roman) => (roman !== 'I' && IS_ROMAN.test(roman) ? `${name} the ${englishOrdinal(romanNumber(roman))}` : all)],
        [/(\d)\s?%/g, '$1 percent'], [/\$\s?(\d[\d,]*)/g, '$1 dollars'], [/&/g, ' and '], [/(\d)\s*[-–—]\s*(?=\d)/g, '$1 to '],
        [/\b(\d{1,9})(st|nd|rd|th)\b/g, (_, digits) => englishOrdinal(Number(digits))],
        [/\b(\d+):00\b(?! ?[ap]\.?m)/gi, "$1 o'clock"], [/(\d):00\b/g, '$1 '], [/(\d):(?=\d)/g, '$1 '], [/(\d)\.(\d+)/g, (_, whole, part) => `${whole} point ${digitByDigit(part, EN_SMALL)}`],
        [/\b(1[1-9]\d\d|20\d\d)\b(?!,\d)/g, (_, year) => englishYear(Number(year))],
        [/(\d),(?=\d{3}(?!\d))/g, '$1'],
        [/\d+/g, (digits) => (Number(digits) > LARGEST ? digitByDigit(digits, EN_SMALL) : englishNumber(Number(digits)))],
    ],
    es: [
        [/\bSto\./g, 'Santo'], [/\bSta\./g, 'Santa'], [/\bS\.(?= ?\p{Lu}\p{Ll})/gu, 'San'], [/\bDr\./g, 'Doctor'], [/\bDra\./g, 'Doctora'], [/\bSr\./g, 'Señor'], [/\bSra\./g, 'Señora'], [/\bUds?\./g, (all) => (all.length > 3 ? 'ustedes' : 'usted')],
        [/\betc\./gi, 'etcétera'], [/\bp\. ?ej\./gi, 'por ejemplo'], [/\b(cfr?)\./gi, 'véase'], [/\bvv?\. ?(?=\d)/g, 'versículo '], [/\ba\. ?C\./g, 'antes de Cristo'], [/\bd\. ?C\./g, 'después de Cristo'],
        [/(siglos?|capítulo|volumen|parte|guerra mundial) ([IVX]+)(?![\p{L}])/giu, (all, name, roman) => (IS_ROMAN.test(roman) ? `${name} ${spanishNumber(romanNumber(roman))}` : all)],
        [/(\p{Lu}\p{Ll}+) ([IVX]+)(?![\p{L}])/gu, (all, name, roman) => {
            if (!IS_ROMAN.test(roman)) return all;
            const number = romanNumber(roman);
            return `${name} ${number > 10 ? spanishNumber(number) : /a$|Isabel$/.test(name) ? ES_ORDINAL[number].replace(/o$/, 'a') : ES_ORDINAL[number]}`;
        }],
        [/(\d)\s?%/g, '$1 por ciento'], [/\$\s?(\d[\d.,]*)/g, '$1 dólares'], [/&/g, ' y '], [/(\d)[.,](?=\d{3}(?!\d))/g, '$1'], [/(\d)\s*[-–—]\s*(?=\d)/g, '$1 a '],
        [/(\d):00\b/g, '$1 '], [/(\d):(?=\d)/g, '$1 '], [/(\d)\.(\d+)/g, (_, whole, part) => `${whole} punto ${digitByDigit(part, ES_SMALL)}`],
        [/\b(\d+)([ºª°])/g, (_, digits, ending) => (Number(digits) >= 1 && Number(digits) <= 10 ? ES_ORDINAL[Number(digits)].replace(/o$/, ending === 'ª' ? 'a' : 'o') : spanishNumber(Number(digits)))],
        [/(\d+)( (?=\p{Ll}))?/gu, (_, digits, isCounting = '') => (Number(digits) > LARGEST ? digitByDigit(digits, ES_SMALL) : spanishNumber(Number(digits), isCounting !== '')) + isCounting],
    ],
};

export function readable(text: string, language: Language): string {
    const spaced = text.normalize('NFC').replace(/\d(?=[^\P{L}ºª])/gu, (digit, at: number) => (/^\d*(st|nd|rd|th)\b/.test(text.slice(at)) ? digit : `${digit} `));
    return CHANGES[language].reduce((now, [from, to]) => now.replace(from, to as string), spaced).replace(/,(?=\p{L})/gu, ', ').replace(/\s+/g, ' ').trim();
}
