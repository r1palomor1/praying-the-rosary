import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listSourceFiles } from '../test/storageKeyScan';
import { readFileSync } from 'node:fs';

type Utterance = SpeechSynthesisUtterance & { text: string };
let audio: typeof import('./audioOwner');
let spoken: Utterance[];
const speech = () => window.speechSynthesis as unknown as { speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
const end = () => spoken[spoken.length - 1].onend?.(new Event('end') as SpeechSynthesisEvent);
const say = (text: string) => [{ text, gender: 'female' as const }];

beforeEach(async () => {
    vi.resetModules();
    spoken = [];
    speech().speak.mockImplementation((utterance: Utterance) => spoken.push(utterance));
    audio = await import('./audioOwner');
});

describe('only one part of the app speaks at a time', () => {
    it('a new owner silences the one before, who is told once', () => {
        const rosaryLost = vi.fn();
        const rosaryEnd = vi.fn();
        const rosary = audio.requestAudio('rosary', { onLost: rosaryLost });
        rosary.speak(say('Hail Mary'), rosaryEnd);
        const chatEnd = vi.fn();
        const chat = audio.requestAudio('ai-chat', { onLost: vi.fn() });
        expect(speech().cancel).toHaveBeenCalled();
        chat.speak(say('An answer'), chatEnd);
        expect(rosaryLost).toHaveBeenCalledTimes(1);
        spoken[0].onend?.(new Event('end') as SpeechSynthesisEvent);
        expect(rosaryEnd, 'what was silenced does not go on').not.toHaveBeenCalled();
        end();
        expect(chatEnd).toHaveBeenCalledTimes(1);
        expect(rosaryLost).toHaveBeenCalledTimes(1);
    });

    it('without the audio, nobody can speak or stop someone else', () => {
        const old = audio.requestAudio('ai-chat', { onLost: vi.fn() });
        const rosary = audio.requestAudio('rosary', { onLost: vi.fn() });
        rosary.speak(say('Our Father'));
        speech().cancel.mockClear();
        old.stop();
        audio.stopAudioOf('ai-chat');
        expect(old.speak(say('late'))).toBe(false);
        expect(speech().cancel).not.toHaveBeenCalled();
        expect(spoken).toHaveLength(1);
        expect(rosary.isValid).toBe(true);
    });

    it('the same owner may speak again without being told that it stopped', () => {
        const lost = vi.fn();
        audio.requestAudio('bible', { onLost: lost }).speak(say('one'));
        audio.requestAudio('bible', { onLost: lost }).speak(say('two'));
        expect(lost).not.toHaveBeenCalled();
        audio.stopAudioOf('bible');
        expect(lost).not.toHaveBeenCalled();
    });

    it('silencing everyone tells the one who was speaking, also when that fails', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        audio.requestAudio('bible', { onLost: () => { throw new Error('gone'); } }).speak(say('one'));
        expect(() => audio.silenceEveryone()).not.toThrow();
        expect(audio.requestAudio('rosary', { onLost: vi.fn() }).speak(say('two'))).toBe(true);
    });
});

describe('when the voice fails', () => {
    const fail = () => spoken[spoken.length - 1].onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent);

    it('one failure is passed over, but the third in a row stops the audio and tells its owner', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const onLost = vi.fn();
        const onEnd = vi.fn();
        const token = audio.requestAudio('rosary', { onLost });
        token.speak([...say('1'), ...say('2'), ...say('3'), ...say('4'), ...say('5')], onEnd);
        fail();
        fail();
        end();
        fail();
        expect(spoken).toHaveLength(5);
        expect(onLost).not.toHaveBeenCalled();
        end();
        expect(onEnd).toHaveBeenCalledTimes(1);

        token.speak([...say('1'), ...say('2'), ...say('3'), ...say('4')], onEnd);
        fail();
        fail();
        fail();
        expect(spoken).toHaveLength(8);
        expect(onLost).toHaveBeenCalledTimes(1);
        expect(onEnd).toHaveBeenCalledTimes(1);
        expect(token.isValid).toBe(false);
    });
});

it('phrases of one prayer follow each other without interrupting the voice', () => {
    const token = audio.requestAudio('rosary', { onLost: vi.fn() });
    token.speak(say('Hail Mary'));
    end();
    speech().cancel.mockClear();
    token.speak(say('Holy Mary'), undefined, { continues: true });
    expect(speech().cancel).not.toHaveBeenCalled();
    expect(spoken[1].text).toBe('Holy Mary');
    end();
    token.speak(say('Glory Be'));
    expect(speech().cancel).toHaveBeenCalledTimes(1);
});

it('nothing in the app speaks past the owner of the audio', () => {
    const allowed = ['src/audio/audioOwner.ts', 'src/audio/speechPlayer.ts', 'src/context/AppContext.tsx', 'src/utils/ttsManager.ts',
        'src/components/settings/VoiceSettings.tsx', // Only lists the voices
        'src/voices/readingVoice.ts'];
    const others = listSourceFiles().filter((file) => /ttsManager\.|speechSynthesis/.test(readFileSync(file, 'utf8')) && !allowed.includes(file));
    expect(others).toEqual([]);

    const plays = listSourceFiles().filter((file) => /new Audio\(|<audio|AudioContext|clipDeck\./.test(readFileSync(file, 'utf8')));
    expect(plays, 'recordings too').toEqual(['src/audio/audioOwner.ts', 'src/audio/clipDeck.ts', 'src/voices/readingVoice.ts']);
    const reads = listSourceFiles().filter((file) => /readingVoice\.(?!ts)/.test(readFileSync(file, 'utf8')));
    expect(reads, 'the voices of the app too; the settings only choose one').toEqual(['src/audio/audioOwner.ts', 'src/context/AppContext.tsx']);
});
