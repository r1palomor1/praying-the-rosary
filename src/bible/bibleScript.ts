/** Everything the voice says for a day of Bible in a Year, or for a part of it, one phrase after the other. */
import type { Language } from '../types';
import { periodName, type BiblePlanId } from '../utils/biblePlans';
import { chapterNameForVoice, forVoice, getChapterChunks, placeIn } from '../utils/bibleParser';
import { chaptersOf, isWhole, type BibleReading } from '../utils/bibleReadings';
import { countWords } from './readingTime';

export const BIBLE_WORDS = {
    en: {
        day: 'Day', phase: 'Time Period', firstReading: 'First Reading', secondReading: 'Second Reading', psalmProverbs: 'Psalms & Proverbs', gospel: 'Gospel',
        blessing: 'The reading is now complete. May God bless you for your faithful devotion.',
    },
    es: {
        day: 'Día', phase: 'Etapa', firstReading: 'Primera Lectura', secondReading: 'Segunda Lectura', psalmProverbs: 'Salmos y Proverbios', gospel: 'Evangelio',
        blessing: 'La lectura se ha completado. Que Dios te bendiga por tu fiel devoción.',
    },
} as const;

export interface Phrase {
    text: string;
    /** Silence after it, in milliseconds. */
    pause?: number;
    /** What Home shows meanwhile. */
    line: string;
    chapter: string | null;
    /** Which part of the chapter it is, counted as in `getChapterChunks`. */
    part: number | null;
    /** After it the chapter was read. */
    isLast?: boolean;
    words: number;
}

export interface DayToRead {
    plan: BiblePlanId;
    day: number;
    period: string;
    language: Language;
    readings: readonly BibleReading[];
}

interface Asked extends DayToRead {
    /** The names of the chapters, or everything. */
    chapters?: readonly string[];
    isRead: (chapter: string) => boolean;
    /** The last part of a chapter that was heard, or -1. */
    placeOf: (chapter: string) => number;
}

/** What was read is left out, unless all that was asked for was read before. One chapter alone is always read. */
export function scriptOf({ day, period, language, readings, chapters: asked, isRead, placeOf }: Asked): Phrase[] {
    const t = BIBLE_WORDS[language];
    const all = readings.flatMap(chaptersOf);
    const wanted = all.filter(({ title }) => !asked || asked.includes(title));
    const unread = wanted.filter(({ title }) => !isRead(title));
    const toRead = new Set((unread.length === 0 || asked?.length === 1 ? wanted : unread).map(({ title }) => title));
    if (toRead.size === 0) return [];

    const script: Phrase[] = [];
    const say = (text: string, line: string, more: Partial<Phrase> = {}) => script.push({ text, line, chapter: null, part: null, words: countWords(text), ...more });
    const silence = (pause: number) => say(' ', script.at(-1)?.line ?? '', { pause, chapter: script.at(-1)?.chapter ?? null, words: 0 });

    for (const reading of readings) {
        const chapters = chaptersOf(reading).filter(({ title }) => toRead.has(title));
        chapters.forEach(({ title, text }, index) => {
            const heard = placeIn(text, placeOf(title));
            const line = `${reading.title} • ${title}`;
            if (heard < 0) {
                if (script.length === 0 && !asked) {
                    const name = periodName(period, language);
                    say(`${t.day} ${day}. ${t.phase}: ${name}.`, `${t.day} ${day} • ${name}`, { pause: 800 });
                }
                if (index === 0) say(reading.title, reading.title, { pause: 500 });
                // The book and the chapter, also when they are the whole reading
                say(chapterNameForVoice(title, language), line, { pause: 400, chapter: title });
            }
            const parts = getChapterChunks(text);
            parts.forEach((part, at) => {
                if (at > heard) say(forVoice(part), line, { chapter: title, part: at, isLast: at === parts.length - 1 });
            });
            silence(index < chapters.length - 1 ? 800 : 1000);
        });
    }

    // It says that the reading is complete
    const isDayDone = isWhole(readings) && (asked ? unread.length > 0 : true) && all.every(({ title }) => toRead.has(title) || isRead(title));
    if (isDayDone) say(t.blessing, t.blessing, { pause: 1000 });
    return script;
}
