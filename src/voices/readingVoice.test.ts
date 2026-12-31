import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudio, installFakeSound } from '../test/fakeSound';
import type { SpokenSegment } from '../utils/ttsManager';
import type { VoiceQuestion } from './voiceWorker';

/** What the worker is asked for. It answers with the text as the address of the sound. */
let asked: VoiceQuestion[];
let isHere: boolean;
let failsAt: (text: string) => boolean;
vi.mock('./voiceMaker', () => ({
    isOnDevice: () => Promise.resolve(isHere),
    voiceMaker: {
        make: (question: VoiceQuestion, isWanted: () => boolean) => {
            if (!isWanted()) return Promise.reject(new Error('Not needed any more'));
            asked.push(question);
            return failsAt(question.text) ? Promise.reject(new Error('broken')) : Promise.resolve({ address: `made:${question.text}`, seconds: 2 });
        },
    },
}));

type Utterance = SpeechSynthesisUtterance & { text: string };
let audio: typeof import('../audio/audioOwner');
let voice: typeof import('./readingVoice').readingVoice;
let phone: Utterance[];
const said = (text: string, more: Partial<SpokenSegment> = {}): SpokenSegment => ({ text, gender: 'female', ...more });
const settled = () => new Promise((resolve) => setTimeout(resolve));
const now = () => FakeAudio.playing.map(({ src }) => src);
/** It is heard to its end, and what comes next begins. */
const endOfSound = async () => {
    FakeAudio.playing[0].end();
    await settled();
};
const byPhone = () => phone.map(({ text }) => text.replace(/^\u200B /, '')).filter(Boolean);
const setHidden = (hidden: boolean) => vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);

beforeEach(async () => {
    vi.resetModules();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    installFakeSound();
    asked = [];
    phone = [];
    isHere = true;
    failsAt = () => false;
    vi.mocked(window.speechSynthesis.speak).mockImplementation((utterance) => void phone.push(utterance as Utterance));
    audio = await import('../audio/audioOwner');
    voice = (await import('./readingVoice')).readingVoice;
    voice.setVoices({ en: 'female' });
    return () => vi.restoreAllMocks();
});

describe('who speaks', () => {
    it('without a choice, the voice of the phone', async () => {
        voice.setVoices({ es: 'female' });
        audio.requestAudio('bible', { onLost: vi.fn() }).speak([said('In the beginning')]);
        await settled();
        expect(byPhone()).toEqual(['In the beginning']);
        expect(asked).toEqual([]);
    });

    it.each(['bible', 'readings', 'ai-chat', 'inspiration'] as const)('%s has the chosen voice', async (owner) => {
        voice.setVoices({ en: 'male' });
        audio.requestAudio(owner, { onLost: vi.fn() }).speak([said('In the beginning')]);
        await settled();
        expect(asked).toMatchObject([{ voice: 'john', text: 'In the beginning' }]);
        expect(now()).toEqual(['made:In the beginning']);
        expect(byPhone()).toEqual([]);
    });

    it.each(['rosary', 'sacred', 'sacred-quick-play', 'app'] as const)('%s never has it', async (owner) => {
        audio.requestAudio(owner, { onLost: vi.fn() }).speak([said('Hail Mary')]);
        await settled();
        expect(asked).toEqual([]);
        expect(byPhone()).toEqual(['Hail Mary']);
    });

    it('a voice that is not on the device is read by the phone, and is tried again the next time', async () => {
        isHere = false;
        const onEnd = vi.fn();
        for (let time = 0; time < 3; time++) audio.requestAudio('bible', { onLost: vi.fn() }).speak([said('In the beginning')], onEnd);
        await settled();
        expect(asked).toEqual([]);
        expect(byPhone()).toEqual(['In the beginning']);
        phone.at(-1)!.onend!(new Event('end') as SpeechSynthesisEvent);
        expect(onEnd).toHaveBeenCalledTimes(1);
        isHere = true;
        audio.requestAudio('bible', { onLost: vi.fn() }).speak([said('In the beginning')]);
        await settled();
        expect(now()).toEqual(['made:In the beginning']);
    });
});

describe('a text', () => {
    it('tells when each part starts and ends, in order, and stops at the end', async () => {
        const order: string[] = [];
        const part = (name: string, more: Partial<SpokenSegment> = {}) => said(name, { onStart: () => order.push(`${name} starts`), onEnd: () => order.push(`${name} ends`), ...more });
        audio.requestAudio('bible', { onLost: vi.fn() }).speak([part('one', { postPause: 800 }), part(' ', { postPause: 500 }), part('three')], () => order.push('end'));
        await settled();
        expect(order).toEqual(['one starts']);
        expect(asked.map(({ text, silence }) => [text, silence])).toEqual([['one', 0.8], ['three', 0.3]]);
        await endOfSound();
        expect(order).toEqual(['one starts', 'one ends', '  starts']);
        // The silence between them is a sound too, because a locked phone lets no timer run
        FakeAudio.all.find(({ paused, loop, src }) => !paused && !loop && src.includes('silence'))!.end();
        await settled();
        expect(order.slice(3)).toEqual(['  ends', 'three starts']);
        await endOfSound();
        expect(order.slice(5)).toEqual(['three ends', 'end']);
        expect(FakeAudio.all.every(({ paused }) => paused), 'also the silence below').toBe(true);
    });

    it('is made about a minute ahead, begins with a short part, and has the speed of the settings', async () => {
        const verse = 'And God saw everything that he had made, and, behold, it was very good, and there was evening and morning.';
        audio.requestAudio('bible', { onLost: vi.fn() }).speak(Array.from({ length: 40 }, () => said(verse, { rate: 1.02 })));
        await settled();
        expect(asked[0].text.length).toBeLessThanOrEqual(90);
        const letters = () => asked.reduce((sum, { text }) => sum + text.length, 0);
        expect(letters()).toBeGreaterThan(850);
        expect(letters()).toBeLessThan(1_200);
        expect(FakeAudio.playing[0].playbackRate).toBeCloseTo(1.2);
        const { length } = asked;
        await endOfSound();
        expect(asked.length).toBeGreaterThan(length);
    });

    it('has its numbers in words', async () => {
        audio.requestAudio('readings', { onLost: vi.fn() }).speak([said('“The people were 42,360.”')]);
        await settled();
        expect(asked[0].text).toBe('The people were forty two thousand three hundred sixty.');
    });

    it('stops at once, and nothing of it goes on', async () => {
        const onEnd = vi.fn();
        const token = audio.requestAudio('bible', { onLost: vi.fn() });
        token.speak([said('one'), said('two')], onEnd);
        await settled();
        token.stop();
        expect(FakeAudio.all.every(({ paused }) => paused)).toBe(true);
        await settled();
        expect(now()).toEqual([]);
        expect(onEnd).not.toHaveBeenCalled();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('made:one');
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('made:two');
    });

    it('a call, or another app, is told to the screen', async () => {
        const onLost = vi.fn();
        audio.requestAudio('bible', { onLost }).speak([said('one'), said('two')]);
        await settled();
        FakeAudio.playing[0].pause();
        expect(onLost).toHaveBeenCalledTimes(1);
        await settled();
        expect(now()).toEqual([]);
    });
});

describe('when the voice fails', () => {
    it('the phone says the rest, and nothing twice', async () => {
        failsAt = (text) => text === 'two';
        const order: string[] = [];
        const part = (name: string) => said(name, { onStart: () => order.push(`${name} starts`), onEnd: () => order.push(`${name} ends`) });
        const onEnd = vi.fn();
        audio.requestAudio('bible', { onLost: vi.fn() }).speak([part('one'), part('two'), part('three')], onEnd);
        await settled();
        await endOfSound();
        expect(byPhone()).toEqual(['two']);
        for (let index = phone.length - 1; index < phone.length; index++) {
            phone[index].onstart!(new Event('start') as SpeechSynthesisEvent);
            phone[index].onend!(new Event('end') as SpeechSynthesisEvent);
        }
        expect(byPhone()).toEqual(['two', 'three']);
        expect(order).toEqual(['one starts', 'one ends', 'two starts', 'two ends', 'three starts', 'three ends']);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });

    it('a later part that fails is not reported before its turn', async () => {
        failsAt = (text) => text === 'three';
        const onUnhandled = vi.fn();
        process.on('unhandledRejection', onUnhandled);
        audio.requestAudio('bible', { onLost: vi.fn() }).speak([said('one'), said('two'), said('three')]);
        await settled();
        await settled();
        process.off('unhandledRejection', onUnhandled);
        expect(onUnhandled).not.toHaveBeenCalled();
        expect(now()).toEqual(['made:one']);
        await endOfSound();
        await endOfSound();
        expect(byPhone()).toEqual(['three']);
    });

    it('on a locked phone it stops, because nobody would hear the rest', async () => {
        setHidden(true);
        failsAt = () => true;
        const onLost = vi.fn();
        const onEnd = vi.fn();
        audio.requestAudio('bible', { onLost }).speak([said('one')], onEnd);
        await settled();
        expect(byPhone()).toEqual([]);
        expect(onLost).toHaveBeenCalledTimes(1);
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('twice in a row, the phone reads until someone chooses again', async () => {
        failsAt = () => true;
        const speak = async () => {
            asked = [];
            audio.requestAudio('bible', { onLost: vi.fn() }).speak([said('one')]);
            await settled();
            return asked.length;
        };
        expect([await speak(), await speak(), await speak()]).toEqual([1, 1, 0]);
        voice.setVoices({ en: 'female' });
        expect(await speak()).toBe(1);
    });
});
