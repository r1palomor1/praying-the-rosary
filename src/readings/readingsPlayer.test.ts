import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Said { text: string; onStart?: () => void; onEnd?: () => void }
const voice = vi.hoisted(() => ({ segments: [] as Said[], done: undefined as (() => void) | undefined, at: 0, lost: undefined as (() => void) | undefined }));
vi.mock('../audio/audioOwner', () => ({
    requestAudio: (_: string, { onLost }: { onLost: () => void }) => ({
        isByPhone: true,
        speak: (segments: Said[], done: () => void) => { Object.assign(voice, { segments, done, at: 0, lost: onLost }); segments[0]?.onStart?.(); return true; },
    }),
    stopAudioOf: () => { voice.segments = []; },
}));
const player = await import('./readingsPlayer');
import type { Part } from './parts';

const DATE = '2027-01-12';
const part = (id: string, title: string, citation: string, text: string, more: Partial<Part> = {}): Part => ({ id, title, citation, text, alternatives: [], isGospel: false, ...more });
const sentences = (name: string, count: number) => Array.from({ length: count }, (_, index) => `${name} ${index + 1}.`).join('\n');
const PARTS = [
    part('usccb-0', 'First Reading', 'Acts 6:8-10', sentences('First', 3)),
    part('usccb-1', 'Gospel', 'Luke 1:39-45', sentences('Gospel', 2), { isGospel: true }),
    part('reflection', 'The Words of the Popes', '', sentences('Pope', 1)),
];
const DAY = { date: DATE, language: 'en' as const, title: 'Test day', parts: PARTS };
const now = () => voice.segments[voice.at]?.text ?? null;
const finish = () => { const { segments, at, done } = voice; segments[at].onEnd?.(); if (voice.segments !== segments) return; voice.at++; if (voice.at < segments.length) segments[voice.at].onStart?.(); else done?.(); };
const finishAll = () => { const said: string[] = []; while (player.getDailyReadingsPlaying() && now() !== null) { said.push(now()!); finish(); } return said; };
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');

beforeEach(() => { player.killDailyReadingsPlayback(); localStorage.clear(); });

describe('the voice of Daily Readings', () => {
    it('reads the day in order, marks each part after its last words, and then the day', () => {
        player.playReadings(DAY);
        expect(finishAll()).toEqual(['Test day', 'First Reading', 'Acts, 6, verses 8 to 10', 'First 1.', 'First 2.', 'First 3.', 'Gospel', 'Luke, 1, verses 39 to 45', 'Gospel 1.', 'Gospel 2.', 'The Words of the Popes', 'Pope 1.', expect.stringMatching(/^The reading is now complete/)]);
        expect(stored(`dailyReadings_completed_${DATE}`)).toEqual(['usccb-0', 'usccb-1', 'reflection']);
        expect(stored('dailyReadings_history')).toEqual([DATE]);
        expect(player.getReadingsPlayer().status).toBe('idle');
    });

    it('a part that was interrupted is not passed over', () => {
        player.playReadings(DAY);
        for (let step = 0; step < 4; step++) finish();
        expect(now()).toBe('First 2.');
        expect(localStorage.getItem(`dailyReadings_chunk_progress_${DATE}_usccb-0`)).toBe('0');
        player.pauseReadings();
        player.resumeReadings();
        expect(now()).toBe('First 2.');
        player.killDailyReadingsPlayback();
        player.playReadings(DAY);
        expect(now(), 'without its name once more').toBe('First 2.');
        expect(stored(`dailyReadings_completed_${DATE}`)).toBeNull();
    });

    it('a place behind the end of a shorter text: that reading begins again', () => {
        localStorage.setItem(`dailyReadings_chunk_progress_${DATE}_usccb-0`, '9');
        player.playReadings(DAY, { id: 'usccb-0', asked: ['usccb-0'] });
        expect(now()).toBe('First Reading');
        finishAll();
        expect(localStorage.getItem(`dailyReadings_chunk_progress_${DATE}_usccb-0`)).toBeNull();
    });

    it('only the Gospel: nothing else is read or marked, and no blessing says that all is complete', () => {
        player.playReadings(DAY, { id: 'gospel', asked: ['usccb-1'] });
        expect(finishAll()).toEqual(['Gospel', 'Luke, 1, verses 39 to 45', 'Gospel 1.', 'Gospel 2.']);
        expect(stored(`dailyReadings_completed_${DATE}`)).toEqual(['usccb-1']);
        expect(stored('dailyReadings_history')).toBeNull();
        player.playReadings(DAY);
        expect(finishAll().join(' ')).not.toMatch(/Gospel 1/);
        expect(stored('dailyReadings_history')).toEqual([DATE]);
    });

    it('a text that was not loaded is not read, and the day stays open', () => {
        player.playReadings({ ...DAY, parts: [PARTS[0], { ...PARTS[1], text: ' ' }] });
        expect(finishAll().join(' ')).not.toMatch(/Gospel|complete/);
        expect(stored('dailyReadings_history')).toBeNull();
        expect(player.playReadings({ ...DAY, parts: [] })).toBe(false);
    });

    it('the words of the Popes came while the voice was reading: they follow, and then the day is read', () => {
        player.playReadings({ ...DAY, parts: PARTS.slice(0, 2) });
        player.noteLoadedDay({ ...DAY, parts: PARTS });
        expect(finishAll().slice(-3)).toEqual(['The Words of the Popes', 'Pope 1.', expect.stringMatching(/complete/)]);
        expect(stored('dailyReadings_history')).toEqual([DATE]);
    });

    it('another day, or the other language, was loaded meanwhile: that changes nothing', () => {
        player.playReadings({ ...DAY, parts: PARTS.slice(0, 2) });
        player.noteLoadedDay({ ...DAY, date: '2027-01-13' });
        player.noteLoadedDay({ ...DAY, language: 'es' });
        expect(finishAll().join(' ')).not.toContain('Pope 1.');
    });

    it('a day that was read stays read, and is read again as a whole', () => {
        localStorage.setItem('dailyReadings_history', JSON.stringify([DATE]));
        localStorage.setItem(`dailyReadings_completed_${DATE}`, '["usccb-0"]');
        player.playReadings(DAY);
        expect(finishAll()).toContain('First 1.');
        expect(stored('dailyReadings_history')).toEqual([DATE]);
    });

    it('someone else speaks: it pauses, and Home and the page see the same', () => {
        const heard: boolean[] = [];
        const listen = (event: Event) => heard.push((event as CustomEvent).detail.playing);
        window.addEventListener('dailyReading:playState', listen);
        player.playReadings(DAY);
        voice.lost!();
        expect(player.getReadingsPlayer()).toMatchObject({ status: 'paused', date: DATE, language: 'en' });
        player.killDailyReadingsPlayback();
        window.removeEventListener('dailyReading:playState', listen);
        expect(heard[0]).toBe(true);
        expect(heard.at(-1)).toBe(false);
    });
});
