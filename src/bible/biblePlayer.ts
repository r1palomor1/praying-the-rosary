/**
 * The one voice of Bible in a Year. The page of the day, the reader and the quick play on Home all use it, so they always
 * show the same. It goes on when its screen is left, and writes down itself what was read.
 */
import { requestAudio, stopAudioOf, type AudioToken } from '../audio/audioOwner';
import type { Language } from '../types';
import type { BiblePlanId } from '../utils/biblePlans';
import { completeDayIfRead, isChapterRead, markChapter, placeOf, savePlace } from './bibleMarks';
import { scriptOf, type DayToRead, type Phrase } from './bibleScript';

export interface BiblePlayerState {
    status: 'idle' | 'playing' | 'paused';
    /** What was started: the whole day, or some chapters of it. */
    id: string | null;
    plan: BiblePlanId | null;
    day: number | null;
    language: Language | null;
    chapter: string | null;
    /** The part of the chapter that is said now, counted as in `getChapterChunks`. Null during its name. */
    part: number | null;
    line: string | null;
    /** How long all of it is, and what is left of it. */
    words: number;
    wordsLeft: number;
    /** The voice of the phone reads, which stops when the phone is locked. The voices of the app go on. */
    isByPhone: boolean;
}

const IDLE: BiblePlayerState = { status: 'idle', id: null, plan: null, day: null, language: null, chapter: null, part: null, line: null, words: 0, wordsLeft: 0, isByPhone: false };

let state = IDLE;
let script: Phrase[] = [];
let reading: DayToRead | null = null;
let index = 0;
let token: AudioToken | null = null;
const listeners = new Set<() => void>();

function change(next: BiblePlayerState): void {
    const before = state;
    state = next;
    for (const listener of listeners) listener();
    if ((before.status === 'playing') === (next.status === 'playing') && before.id === next.id) return;
    window.dispatchEvent(new CustomEvent('bible:playState', { detail: { playing: next.status === 'playing', id: next.id } }));
}

const wordsFrom = (at: number) => script.slice(at).reduce((sum, { words }) => sum + words, 0);

const showPhrase = (at: number) => {
    index = at;
    const { chapter, part, line } = script[at];
    change({ ...state, status: 'playing', chapter, part, line, wordsLeft: wordsFrom(at), isByPhone: token!.isByPhone });
};

function speakFrom(from: number): void {
    const day = reading!;
    const mine = requestAudio('bible', { onLost: pauseBible });
    token = mine;
    showPhrase(from);
    mine.speak(script.slice(from).map(({ text, pause, chapter, part, isLast }, offset) => ({
        text,
        gender: 'female' as const,
        postPause: pause,
        onStart: () => { if (token === mine) showPhrase(from + offset); },
        // Not when it begins: what was stopped in the middle is not read yet
        onEnd: () => {
            if (token !== mine || chapter === null || part === null) return;
            if (!isLast) return savePlace(day.day, chapter, part);
            markChapter(day.day, chapter);
            completeDayIfRead(day.day, day.readings);
        },
    })), () => { if (token === mine) killBiblePlayback(); });
}

/** Reads the whole day, or only `chapters`. Returns false when there is nothing to read. */
export function playBible(day: DayToRead, { id = 'all', chapters }: { id?: string; chapters?: readonly string[] } = {}): boolean {
    const next = scriptOf({ ...day, chapters, isRead: (title) => isChapterRead(day.day, title), placeOf: (title) => placeOf(day.day, title) });
    if (next.length === 0) return false;
    script = next;
    reading = day;
    change({ ...IDLE, status: 'playing', id, plan: day.plan, day: day.day, language: day.language, words: wordsFrom(0) });
    speakFrom(0);
    return true;
}

/** The voice stops, and goes on later with the words that were interrupted. */
export function pauseBible(): void {
    if (state.status !== 'playing') return;
    token = null;
    stopAudioOf('bible');
    change({ ...state, status: 'paused' });
}

export function resumeBible(): void {
    if (state.status === 'paused') speakFrom(index);
}

/** To the next chapter, or back to where this one began, or the one before it. Nothing is marked as read by that. */
export function skipChapter(by: 1 | -1): void {
    if (state.status === 'idle') return;
    const beginnings = script.flatMap(({ chapter }, at) => (chapter !== null && chapter !== script[at - 1]?.chapter ? [at] : []));
    // A moment after its beginning "back" means the chapter before
    const to = by === 1 ? beginnings.find((at) => at > index) : beginnings.filter((at) => at < index - 1).at(-1) ?? beginnings[0];
    if (to !== undefined) speakFrom(to);
}

/** Ends it. The place in the chapter is kept. Safe to call from anywhere. */
export function killBiblePlayback(): void {
    token = null;
    stopAudioOf('bible');
    script = [];
    reading = null;
    index = 0;
    if (state.status !== 'idle') change(IDLE);
}

export const getBiblePlayer = (): BiblePlayerState => state;
export const getBiblePlaying = (): boolean => state.status === 'playing';
export function subscribeToBible(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}
