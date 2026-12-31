import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BibleReading } from '../utils/bibleReadings';

let player: typeof import('./biblePlayer');
let audio: typeof import('../audio/audioOwner');
let spoken: SpeechSynthesisUtterance[];
/** What is being said now. */
const now = () => spoken.at(-1)!.text.replace(/\u200B/g, '').trim();
/** It has been said, and what follows it begins. */
const finish = () => {
    spoken.at(-1)!.onend!(new Event('end') as SpeechSynthesisEvent);
    vi.advanceTimersByTime(2000);
    if (!now() && player.getBiblePlaying()) finish();
};
const finishUntil = (words: string) => { for (let part = 0; part < 30 && now() !== words; part++) finish(); expect(now()).toBe(words); };

const reading = (title: string, ...chapters: [title: string, text: string][]): BibleReading =>
    ({ status: 'ok', title, citation: title, chapters: chapters.map(([title, text]) => ({ title, text, paragraphs: [] })) });
const READINGS = [reading('First', ['Genesis 1', '[1] One.\n\n[2] Two.'], ['Genesis 2', '[1] Three.']), reading('Psalm', ['Psalms 19', '[1] Four.'])];
const DAY = { plan: 'first', day: 5, period: 'Early World', language: 'en', readings: READINGS } as const;
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');

beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    spoken = [];
    vi.mocked(window.speechSynthesis.speak).mockImplementation((utterance) => {
        spoken.push(utterance);
        utterance.onstart?.(new Event('start') as SpeechSynthesisEvent);
    });
    audio = await import('../audio/audioOwner');
    player = await import('./biblePlayer');
    return () => vi.useRealTimers();
});

describe('one voice for the Bible', () => {
    it('says where it is, and writes down what was read when it has finished', () => {
        expect(player.playBible(DAY)).toBe(true);
        expect(player.getBiblePlayer()).toMatchObject({ status: 'playing', id: 'all', day: 5, chapter: null, isByPhone: true });
        finishUntil('One.');
        expect(player.getBiblePlayer()).toMatchObject({ chapter: 'Genesis 1', part: 0 });
        finishUntil('Two.');
        expect(stored('bible_chapter_chunk_progress')).toEqual({ '5_Genesis 1': 0 });
        expect(stored('bible_completed_chapters'), 'not when its last part begins').toBeNull();
        finish();
        expect(stored('bible_completed_chapters')).toEqual({ 5: ['Genesis 1'] });
        expect(stored('bible_chapter_chunk_progress'), 'the place is not needed any longer').toEqual({});
        finishUntil('Four.');
        expect(stored('bible_completed_days')).toBeNull();
        finish();
        expect(stored('bible_completed_days')).toEqual([5]);
        expect(now()).toMatch(/^The reading is now complete/);
        spoken.at(-1)!.onend!(new Event('end') as SpeechSynthesisEvent);
        vi.advanceTimersByTime(2000);
        expect(player.getBiblePlayer().status).toBe('idle');
    });

    it('a pause goes on with the interrupted words, without the names before them', () => {
        player.playBible(DAY);
        finishUntil('Two.');
        player.pauseBible();
        expect(player.getBiblePlayer()).toMatchObject({ status: 'paused', chapter: 'Genesis 1', part: 1 });
        const { length } = spoken;
        spoken.at(-1)!.onend!(new Event('end') as SpeechSynthesisEvent);
        vi.advanceTimersByTime(2000);
        expect(spoken).toHaveLength(length);
        expect(stored('bible_completed_chapters'), 'it was not heard to its end').toBeNull();
        player.resumeBible();
        expect(now()).toBe('Two.');
        finish();
        expect(now()).toBe('Genesis, 2');
    });

    it('waits at its place when something else begins to speak', () => {
        player.playBible(DAY);
        finishUntil('Three.');
        const rosary = audio.requestAudio('rosary', { onLost: vi.fn() });
        expect(player.getBiblePlayer().status).toBe('paused');
        expect(rosary.isValid).toBe(true);
        player.killBiblePlayback();
        expect(rosary.isValid, 'closing it does not stop someone else').toBe(true);
        expect(player.getBiblePlayer().status).toBe('idle');
    });

    it('goes to the next chapter and back, and marks nothing by that', () => {
        player.playBible(DAY);
        finishUntil('Two.');
        player.skipChapter(1);
        expect(now()).toBe('Genesis, 2');
        player.skipChapter(-1);
        expect(now(), 'at the beginning of a chapter: the one before').toBe('Genesis, 1');
        player.skipChapter(1);
        finishUntil('Three.');
        player.skipChapter(1);
        expect(now()).toMatch(/^Psalms, 19|^Psalm$/);
        expect(stored('bible_completed_chapters')).toBeNull();
        player.skipChapter(1);
        expect(player.getBiblePlayer().status, 'there is no other chapter').toBe('playing');
    });

    it('back in the middle of a chapter: its beginning', () => {
        player.playBible(DAY);
        finishUntil('Two.');
        player.skipChapter(-1);
        expect(now()).toBe('Genesis, 1');
    });

    it('tells everyone, also with the event that Home and the update know', () => {
        const events: boolean[] = [];
        const listener = (event: Event) => events.push((event as CustomEvent).detail.playing);
        window.addEventListener('bible:playState', listener);
        const heard = vi.fn();
        const leave = player.subscribeToBible(heard);
        player.playBible(DAY);
        finishUntil('One.');
        player.pauseBible();
        player.killBiblePlayback();
        expect(events[0]).toBe(true);
        expect(events.at(-1)).toBe(false);
        expect(player.getBiblePlaying()).toBe(false);
        const { length } = heard.mock.calls;
        leave();
        player.playBible(DAY);
        expect(heard).toHaveBeenCalledTimes(length);
        window.removeEventListener('bible:playState', listener);
    });

    it('another start replaces the one before', () => {
        player.playBible(DAY);
        finishUntil('One.');
        player.playBible(DAY, { id: 'chapter-Psalms 19', chapters: ['Psalms 19'] });
        expect(now()).toBe('Psalm');
        expect(player.getBiblePlayer()).toMatchObject({ id: 'chapter-Psalms 19', status: 'playing' });
        finishUntil('Four.');
        finish();
        expect(stored('bible_completed_chapters')).toEqual({ 5: ['Psalms 19'] });
    });

    it('less is left with every phrase', () => {
        player.playBible(DAY);
        const before = player.getBiblePlayer().wordsLeft;
        finishUntil('Four.');
        expect(player.getBiblePlayer().wordsLeft).toBeLessThan(before);
    });
});
