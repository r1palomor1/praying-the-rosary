import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickVoice } from './phoneVoices';
import { speechChunks } from './speechChunks';

type Manager = typeof import('./ttsManager').ttsManager;
let manager: Manager;
let spoken: SpeechSynthesisUtterance[];
const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;
const say = (...texts: string[]) => void manager.speakSegments(texts.map((text) => ({ text, gender: 'female' as const })));
const end = () => spoken[spoken.length - 1].onend?.(new Event('end') as SpeechSynthesisEvent);

beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    spoken = [];
    vi.mocked(window.speechSynthesis.speak).mockImplementation((utterance) => { spoken.push(utterance); });
    manager = (await import('./ttsManager')).ttsManager;
    return () => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    };
});

describe('which voice is chosen', () => {
    it('"Female" is not taken for a man, and the two roles get different voices', () => {
        const voices = [voice('English Female', 'en-US'), voice('English Male', 'en-US')];
        expect(pickVoice(voices, 'en', 'leader')?.name).toBe('English Female');
        expect(pickVoice(voices, 'en', 'response')?.name).toBe('English Male');
    });

    it('the region counts first, then a good voice, then one that works offline', () => {
        const voices = [
            voice('Daniel', 'en-GB'), voice('Plain', 'en_US'), voice('Google US English', 'en-US', false), voice('Other', 'en-US', false),
            voice('Monica', 'es-AR'), voice('Uno', 'es-MX', false), voice('Dos', 'es-MX'),
        ];
        expect(pickVoice(voices, 'en', 'leader')?.name).toBe('Google US English');
        expect(pickVoice(voices, 'en', 'response')?.name, 'of the same region').toBe('Plain');
        expect(pickVoice(voices, 'es', 'leader')?.name).toBe('Dos');
        expect(pickVoice([voice('Only', 'es-ES')], 'es', 'response')?.name).toBe('Only');
        expect(pickVoice(voices.slice(0, 1), 'es', 'leader')).toBeNull();
    });

    it('a voice that someone chose is used where the device has it', () => {
        const voices = [voice('Zira', 'en-US'), voice('David', 'en-US'), voice('Daniel', 'en-GB')];
        const chosen = { en: { leader: 'David', response: 'Daniel' } };
        expect(pickVoice(voices, 'en', 'leader', chosen)?.name).toBe('David');
        expect(pickVoice(voices, 'en', 'response', chosen)?.name).toBe('Daniel');
        expect(pickVoice(voices.slice(0, 1), 'en', 'response', chosen)?.name).toBe('Zira');
    });

    it('it waits up to two seconds for a browser that does not know its voices yet, and not again', async () => {
        const getVoices = vi.spyOn(window.speechSynthesis, 'getVoices').mockReturnValue([]);
        say('Hail Mary');
        await vi.advanceTimersByTimeAsync(1_900);
        expect(spoken).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(200);
        expect(spoken).toHaveLength(1);
        end();
        say('Holy Mary');
        expect(spoken).toHaveLength(2);
        expect(getVoices).toHaveBeenCalled();
    });
});

describe('a long text', () => {
    it('is cut into parts of at most 200 letters, at the end of a sentence where possible', () => {
        const text = `${'Blessed are they. '.repeat(20)}${'a long sentence without an end, '.repeat(12)}${'word '.repeat(80)}`.trim();
        const parts = speechChunks(text);
        expect(Math.max(...parts.map(({ length }) => length))).toBeLessThanOrEqual(200);
        expect(parts.join(' ')).toBe(text);
        expect(parts[0]).toMatch(/they\.$/);
        expect(speechChunks('Amen.')).toEqual(['Amen.']);
    });

    it('is one text for whoever asked for it', () => {
        const onEnd = vi.fn();
        manager.setOnEnd(onEnd);
        say('Blessed are the poor in spirit, for theirs is the kingdom. '.repeat(8));
        expect(spoken).toHaveLength(1);
        while (onEnd.mock.calls.length === 0) end();
        expect(spoken.length).toBeGreaterThan(2);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });
});

describe('a voice that does not answer', () => {
    it('counts as a failure, and the third in a row stops the audio: nothing is prayed in silence', () => {
        const onEnd = vi.fn();
        const onVoiceFailed = vi.fn();
        manager.setOnEnd(onEnd);
        manager.setOnVoiceFailed(onVoiceFailed);
        say('One short text', 'Two short texts', 'Three short texts', 'Four short texts');
        vi.advanceTimersByTime(5_000);
        expect(spoken).toHaveLength(1);
        vi.advanceTimersByTime(10_000);
        expect(spoken).toHaveLength(2);
        expect(onVoiceFailed).not.toHaveBeenCalled();
        vi.advanceTimersByTime(60_000);
        expect(spoken).toHaveLength(3);
        expect(onVoiceFailed).toHaveBeenCalledTimes(1);
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('one that answers slowly is not interrupted', () => {
        const onEnd = vi.fn();
        manager.setOnEnd(onEnd);
        say('Our Father, who art in heaven, hallowed be thy name');
        vi.advanceTimersByTime(9_000);
        end();
        expect(onEnd).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(60_000);
        expect(spoken).toHaveLength(1);
    });
});

it('where there is no voice at all, it says so instead of failing', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const onVoiceFailed = vi.fn();
    manager.setOnVoiceFailed(onVoiceFailed);
    expect(manager.available).toBe(false);
    expect(() => {
        say('Hail Mary');
        manager.prepareInTap();
    }).not.toThrow();
    vi.advanceTimersByTime(10);
    expect(onVoiceFailed).toHaveBeenCalledTimes(1);
    expect(() => manager.stop()).not.toThrow();
});

describe('private words', () => {
    const SECRET = 'For Maria, who is ill. '.repeat(12).trim();
    const sayPrivately = (onEnd = vi.fn()) => {
        manager.setOnEnd(onEnd);
        void manager.speakSegments([{ text: SECRET, gender: 'female', isPrivate: true }, { text: 'Our Father', gender: 'female' }]);
        return onEnd;
    };
    const voices = (...all: SpeechSynthesisVoice[]) => vi.spyOn(window.speechSynthesis, 'getVoices').mockReturnValue(all);

    it('are only said by a voice that does not need the internet, in all their parts', async () => {
        voices(voice('Google US English', 'en-US', false), voice('Plain', 'en-GB'));
        sayPrivately();
        await vi.advanceTimersByTimeAsync(0);
        expect(spoken[0].voice?.name).toBe('Plain');
        end();
        expect(spoken[1].voice?.name).toBe('Plain');
        end();
        expect([spoken[2].text, spoken[2].voice?.name]).toEqual(['Our Father', 'Google US English']);
    });

    it('are passed over where there is only a voice from the internet', async () => {
        voices(voice('Google US English', 'en-US', false));
        sayPrivately();
        await vi.advanceTimersByTimeAsync(0);
        expect(spoken.map(({ text }) => text)).toEqual(['Our Father']);
    });

    it('never come into the log, and a voice that does not say them does not stop the Rosary', async () => {
        voices(voice('Plain', 'en-US'));
        const failed = vi.fn();
        manager.setOnVoiceFailed(failed);
        manager.setLanguage('en');
        const onEnd = vi.fn();
        manager.setOnEnd(onEnd);
        void manager.speakSegments([SECRET, SECRET, SECRET, SECRET].map((text) => ({ text, gender: 'female' as const, isPrivate: true })));
        await vi.advanceTimersByTimeAsync(0);
        spoken[0].onerror?.({ error: 'synthesis-failed', utterance: spoken[0] } as SpeechSynthesisErrorEvent);
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        expect(onEnd).toHaveBeenCalledOnce();
        expect(failed).not.toHaveBeenCalled();
        const logged = vi.mocked(console.error).mock.calls;
        expect(logged.length).toBeGreaterThan(3);
        expect(logged.flat().every((part) => typeof part === 'string')).toBe(true);
        expect(JSON.stringify(logged)).not.toContain('Maria');
    });
});
