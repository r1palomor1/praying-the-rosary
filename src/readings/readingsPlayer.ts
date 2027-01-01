/**
 * The one voice of Daily Readings. The page, the reader and the quick play on Home all use it, so they always show the
 * same. It goes on when its screen is left, and writes down itself what was read.
 */
import { requestAudio, stopAudioOf, type AudioToken } from '../audio/audioOwner';
import { countWords } from '../bible/readingTime';
import type { Language } from '../types';
import { getDailyReadingChunks } from '../utils/bibleParser';
import { hasWords } from '../utils/bibleReadings';
import { citationForVoice } from '../utils/citationForVoice';
import { markReadingsRead } from '../utils/dailyReadingsHistory';
import { formatCitation } from '../utils/textSanitizer';
import { isAllThere, loadedDayOf, type Part } from './parts';
import { clearPlace, isPartRead, marksOf, placeOf, savePlace } from './readingMarks';

const BLESSING = {
    en: 'The reading is now complete. May God bless you for your faithful devotion.',
    es: 'La lectura se ha completado. Que Dios te bendiga por tu fiel devoción.',
};

export interface DayToHear {
    /** YYYY-MM-DD */
    date: string;
    language: Language;
    /** The name of the day, such as a feast. */
    title: string;
    parts: readonly Part[];
}

export interface ReadingsPlayerState {
    status: 'idle' | 'playing' | 'paused';
    /** What was started: "all", "gospel", or the id of one part. */
    id: string | null;
    date: string | null;
    language: Language | null;
    /** What is read now. Null during the name of the day and the blessing. */
    part: Pick<Part, 'id' | 'title' | 'citation'> | null;
    /** Which piece of it, counted as in `getDailyReadingChunks`. Null during its name. */
    piece: number | null;
    /** What Home shows meanwhile. */
    line: string | null;
    words: number;
    wordsLeft: number;
    /** The voice of the phone reads, which stops when the phone is locked. */
    isByPhone: boolean;
}

interface Phrase {
    text: string;
    pause: number;
    line: string;
    part: Part | null;
    piece: number | null;
    isLast?: boolean;
    words: number;
}

const IDLE: ReadingsPlayerState = { status: 'idle', id: null, date: null, language: null, part: null, piece: null, line: null, words: 0, wordsLeft: 0, isByPhone: false };

let state = IDLE;
let script: Phrase[] = [];
let day: DayToHear | null = null;
/** The ids of what was asked for, or everything. */
let asked: readonly string[] | undefined;
/** Something was not read before. Then a blessing ends the day. */
let isNew = false;
let index = 0;
let token: AudioToken | null = null;
const listeners = new Set<() => void>();

function change(next: ReadingsPlayerState): void {
    const before = state;
    state = next;
    for (const listener of listeners) listener();
    if ((before.status === 'playing') === (next.status === 'playing')) return;
    window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: next.status === 'playing' } }));
}

const wordsFrom = (at: number) => script.slice(at).reduce((sum, { words }) => sum + words, 0);
const say = (text: string, pause: number, line: string, more: Partial<Phrase> = {}): Phrase => ({ text, pause, line, part: null, piece: null, words: countWords(text), ...more });

/** A part that was begun goes on behind the last piece that was heard, without its name. */
function phrasesOf(part: Part, { date, language }: DayToHear): Phrase[] {
    const heard = placeOf(date, part, language);
    const line = part.citation ? `${part.title}: ${formatCitation(part.citation, language)}` : part.title;
    const place = citationForVoice(part.citation, language);
    const pieces = getDailyReadingChunks(part.text, language);
    return [
        ...(heard >= 0 ? [] : [say(part.title, place ? 500 : 800, line, { part }), ...(place ? [say(place, 800, line, { part })] : [])]),
        ...pieces.map((text, piece) => say(text, piece === pieces.length - 1 ? 1500 : 300, line, { part, piece, isLast: piece === pieces.length - 1 })).slice(heard + 1),
    ];
}

function showPhrase(at: number): void {
    index = at;
    const { part, piece, line } = script[at];
    change({ ...state, status: 'playing', part: part && { id: part.id, title: part.title, citation: part.citation }, piece, line, words: wordsFrom(0), wordsLeft: wordsFrom(at), isByPhone: token!.isByPhone });
}

function speakFrom(from: number, continues = false): void {
    const { date } = day!;
    const mine = requestAudio('readings', { onLost: pauseReadings });
    token = mine;
    showPhrase(from);
    mine.speak(script.slice(from).map(({ text, pause, part, piece, isLast }, offset) => ({
        text,
        gender: 'female' as const,
        postPause: pause,
        onStart: () => { if (token === mine) showPhrase(from + offset); },
        // Not when it begins: what was stopped in the middle is not read yet
        onEnd: () => {
            if (token !== mine || !part || piece === null) return;
            if (!isLast) return savePlace(date, part.id, piece);
            clearPlace(date, part.id);
            markReadingsRead(loadedDayOf(date, day!.parts), [part.id]);
        },
    })), () => {
        if (token !== mine) return;
        const more = whatFollows();
        if (more.length === 0) return killDailyReadingsPlayback();
        const next = script.length;
        script = [...script, ...more];
        speakFrom(next, true);
    }, { continues });
}

/** At the end: a part that was loaded meanwhile, and then the blessing once all of the day was read. */
function whatFollows(): Phrase[] {
    const { date, language, parts } = day!;
    const said = new Set(script.map(({ part }) => part?.id));
    const late = asked ? [] : parts.filter(({ id, text }) => hasWords(text) && !said.has(id) && !marksOf(date).ids.includes(id));
    if (late.length > 0 && isNew) return late.flatMap((part) => phrasesOf(part, day!));
    const hasEnded = script.at(-1)?.part === null;
    const isDone = isNew && isAllThere(parts) && parts.every(({ id }) => marksOf(date).ids.includes(id));
    return isDone && !hasEnded ? [say(BLESSING[language], 1000, BLESSING[language])] : [];
}

/** Reads the day, or only what is `asked` for. What was read is left out, unless all of it was. Returns false when there is nothing to read. */
export function playReadings(next: DayToHear, { id = 'all', asked: only }: { id?: string; asked?: readonly string[] } = {}): boolean {
    const marks = marksOf(next.date);
    const wanted = next.parts.filter((part) => hasWords(part.text) && (!only || only.includes(part.id)));
    const unread = wanted.filter((part) => !isPartRead(marks, part.id));
    const toRead = unread.length > 0 ? unread : wanted;
    if (toRead.length === 0) return false;
    day = next;
    asked = only;
    isNew = !only || unread.length > 0;
    script = toRead.flatMap((part) => phrasesOf(part, next));
    if (!only && next.title && script[0].piece === null) script.unshift(say(next.title, 1000, next.title));
    change({ ...IDLE, status: 'playing', id, date: next.date, language: next.language, words: wordsFrom(0) });
    speakFrom(0);
    return true;
}

/** More of a day was loaded, for example the words of the Popes. It counts for the day, and is read at the end. */
export function noteLoadedDay(loaded: DayToHear): void {
    if (day && day.date === loaded.date && day.language === loaded.language && loaded.parts.length > day.parts.length) day = loaded;
}

/** The voice stops, and goes on later with the words that were interrupted. */
export function pauseReadings(): void {
    if (state.status !== 'playing') return;
    token = null;
    stopAudioOf('readings');
    change({ ...state, status: 'paused' });
}

export function resumeReadings(): void {
    if (state.status === 'paused') speakFrom(index);
}

/** To the next part, or back to where this one began, or the one before it. Nothing is marked as read by that. */
export function skipReading(by: 1 | -1): void {
    if (state.status === 'idle') return;
    const beginnings = script.flatMap(({ part }, at) => (part && part.id !== script[at - 1]?.part?.id ? [at] : []));
    // A moment after its beginning "back" means the part before
    const to = by === 1 ? beginnings.find((at) => at > index) : beginnings.filter((at) => at < index - 2).at(-1) ?? beginnings[0];
    if (to !== undefined) speakFrom(to);
}

/** Ends it. The place in the reading is kept. Safe to call from anywhere. */
export function killDailyReadingsPlayback(): void {
    token = null;
    stopAudioOf('readings');
    script = [];
    day = null;
    index = 0;
    if (state.status !== 'idle') change(IDLE);
}

export const getReadingsPlayer = (): ReadingsPlayerState => state;
export const getDailyReadingsPlaying = (): boolean => state.status === 'playing';
export function subscribeToReadings(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}
