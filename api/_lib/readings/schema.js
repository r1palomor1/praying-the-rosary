/**
 * One shape for the readings of a day, whichever source they come from:
 *
 * `{ date: "2026-12-23", lang, title, source: { id, name, url, copyright }, complete, readings }`, and each
 * reading is `{ kind, title, citation, text, alternatives: [{ citation, text }] }`. `complete` means that the
 * psalm is there too. A kind is first, psalm, second, acclamation, sequence, gospel or other.
 */

/** The same words for the same part, whatever a source calls it. A part of the kind `other` keeps its own title. */
const TITLES = {
    en: { first: 'Reading I', psalm: 'Responsorial Psalm', second: 'Reading II', acclamation: 'Alleluia', sequence: 'Sequence', gospel: 'Gospel' },
    es: { first: 'Primera Lectura', psalm: 'Salmo Responsorial', second: 'Segunda Lectura', acclamation: 'Aclamación antes del Evangelio', sequence: 'Secuencia', gospel: 'Evangelio' },
};

/** Greek letters that look like Latin ones. The Spanish feed has some, and a voice stumbles over them. */
const LOOK_ALIKES = { α: 'a', ε: 'e', ι: 'i', ο: 'o', υ: 'u', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X' };

/** The words stay as they are. Only spaces, empty lines and look-alike letters are put right. */
export function tidy(text) {
    return String(text ?? '')
        .normalize('NFD').replace(/[Α-ω]/g, (letter) => LOOK_ALIKES[letter] ?? letter).normalize('NFC')
        .split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
        // Some lines begin with "R.(2a)": the app knows a response by the space after "R."
        .replace(/^R\.(?=\S)/gm, 'R. ');
}

/** On one line, without a full stop at the end, and "Lucas2, 22-40" as "Lucas 2, 22-40". */
export const tidyCitation = (text) => tidy(text).replaceAll('\n', ' ').replace(/(\p{L}{3})(?=\d)/gu, '$1 ').replace(/\.$/, '');

/** The words of a piece of a page. Each <br> and each paragraph ends a line. */
export function linesOf($, piece) {
    const copy = piece.clone();
    copy.find('br').replaceWith('\n');
    copy.find('p, div, li').addBack('p, div, li').append('\n');
    return tidy(copy.text());
}

/** The page itself may break its lines anywhere. That means nothing. */
export const withoutLineBreaks = (html) => html.replace(/[\r\n\t ]+/g, ' ');

export function dayFrom({ date, lang, title, source, readings }) {
    const parts = readings.filter(({ text }) => text).map(({ kind, title: own, citation, text, alternatives = [] }) => ({
        kind, title: own ?? TITLES[lang][kind], citation: tidyCitation(citation), text, alternatives,
    }));
    return { date, lang, title: tidy(title), source, complete: parts.some(({ kind }) => kind === 'psalm'), readings: parts };
}

const NOT_A_TEXT = /<\/?[a-z][^>]*>|Checking connection|Reader Evangelizo/i;

/** Why a day cannot be used, or null. */
export function validateDay(day, { date, lang }) {
    if (day.date !== date || day.lang !== lang) return 'wrong_date';
    if (day.readings.length === 0) return 'empty';
    if (day.readings.some(({ text, alternatives }) => [text, ...alternatives.map((other) => other.text)].some((words) => NOT_A_TEXT.test(words)))) return 'unreadable';
    const hasGospel = day.readings.some(({ kind, text }) => kind === 'gospel' && text.length >= 80);
    return hasGospel && day.readings.length > 1 ? null : 'incomplete';
}

/** What the route sends. Everything outside `v2` is for older versions of the app. */
export function replyOf(day) {
    const [year, month, dayOfMonth] = day.date.split('-');
    return {
        date: `${month}${dayOfMonth}${year.slice(2)}`,
        source: day.source.url,
        title: day.title,
        lectionary: '',
        readings: day.readings.map(({ title, citation, text }) => ({ title, citation, text })),
        v2: day,
    };
}

const DAY_MS = 86_400_000;
/** How many days a date (YYYY-MM-DD) is from today. */
export const daysFromToday = (date) => Math.round((Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / DAY_MS);
