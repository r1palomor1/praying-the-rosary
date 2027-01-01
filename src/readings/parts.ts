/** The parts of a day of Daily Readings, one after the other: the readings of the Mass and the words of the Popes. */
import type { DayOfReadings } from '../services/massReadings';
import type { Language } from '../types';
import { hasWords } from '../utils/bibleReadings';
import type { LoadedDay } from '../utils/dailyReadingsHistory';

export const REFLECTION_ID = 'reflection';

export interface Reflection {
    title: string;
    content: string;
}

export interface Part {
    /** As it is stored when it was read: "usccb-0", "usccb-1" and so on, or "reflection". */
    id: string;
    title: string;
    citation: string;
    /** Empty when it could not be loaded. */
    text: string;
    /** Each can be read in place of it. */
    alternatives: { citation: string; text: string }[];
    isGospel: boolean;
}

const ORDINALS: Record<string, Record<Language, string>> = {
    I: { en: 'First Reading', es: 'Primera Lectura' }, II: { en: 'Second Reading', es: 'Segunda Lectura' }, III: { en: 'Third Reading', es: 'Tercera Lectura' },
};
const nameOf = (title: string, language: Language) => ORDINALS[/Reading\s+([IVX]+)/i.exec(title)?.[1] ?? '']?.[language] ?? title;

const isGospel = (title: string) => /^(gospel|evangelio)$/i.test(title.trim());
const isPsalm = (title: string) => /psalm|canticle|salmo|cántico/i.test(title);
const isAcclamation = (title: string) => /alleluia|aleluya|acclamation|aclamación|before the gospel|antes del evangelio/i.test(title);

/**
 * The parts are counted as in the official text, which has an Alleluia before the Gospel. Other sources leave it out. Its
 * number stays free then: a Gospel that was read in one source is also read when the next one answers.
 */
export function partsOf(day: DayOfReadings | null, reflection: Reflection | null, language: Language): Part[] {
    const readings = day?.readings ?? [];
    const gospel = readings.findIndex(({ title }) => isGospel(title));
    const hasGap = gospel > 0 && readings.some(({ title }) => isPsalm(title)) && !readings.some(({ title }) => isAcclamation(title));
    return [
        ...readings.map(({ title, citation = '', text }, index): Part => ({
            id: `usccb-${hasGap && index >= gospel ? index + 1 : index}`,
            title: nameOf(title, language),
            citation,
            text,
            alternatives: day?.v2?.readings[index]?.alternatives ?? [],
            isGospel: index === gospel,
        })),
        ...(reflection ? [{ id: REFLECTION_ID, title: reflection.title, citation: '', text: reflection.content, alternatives: [], isGospel: false }] : []),
    ];
}

export const loadedDayOf = (date: string, parts: readonly Part[]): LoadedDay => ({
    date,
    readingIds: parts.filter(({ id }) => id !== REFLECTION_ID).map(({ id }) => id),
    hasReflection: parts.some(({ id }) => id === REFLECTION_ID),
});

/** There are readings, and each of them has its text. */
export const isAllThere = (parts: readonly Part[]): boolean => parts.some(({ id }) => id !== REFLECTION_ID) && parts.every(({ text }) => hasWords(text));

/** "1 John 2:18-21" is "1 John" and "2:18-21". */
export function splitCitation(citation: string): [book: string, place: string] {
    const [, book, place] = /^(\d?\D+?)\s+(\d.*)$/.exec(citation) ?? [];
    return book ? [book, place] : [citation, ''];
}
