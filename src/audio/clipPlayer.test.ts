import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openRosaryScript } from '../engine/rosaryScript';
import type { Phrase, SpokenPart } from '../engine/prayerSession';
import type { Language } from '../types';
import { FakeAudio, installFakeSound, wordsAt } from '../test/fakeSound';

type Utterance = SpeechSynthesisUtterance;
let sound: ReturnType<typeof installFakeSound>;
let player: import('./clipPlayer').ClipPlayer;
let owner: typeof import('./audioOwner');
let spoken: Utterance[];
let parts: (SpokenPart | null)[];
let onEnd: ReturnType<typeof vi.fn<() => void>>;
let onLost: ReturnType<typeof vi.fn<() => void>>;

const FIRST_HAIL_MARY = 12;
const phrasesOf = (step: number, language: Language = 'en') =>
    openRosaryScript('joyful', language, 'full').phrases(step).map((phrase) => ({ ...phrase, text: phrase.text.trim() }));
/** Lets what was asked for arrive, and some time pass. */
const pass = (milliseconds = 0) => vi.advanceTimersByTimeAsync(milliseconds);
const say = (phrase: Phrase, { rate = 0.85, upcoming = [] as Phrase[], language = 'en' as Language } = {}) =>
    player.say(phrase, { language, rate, continues: true, upcoming: () => upcoming }, { onEnd, onLost, onPart: (part) => parts.push(part) });
const now = () => FakeAudio.playing.map(({ src }) => wordsAt(src));
const hide = (hidden: boolean) => vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);

beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sound = installFakeSound();
    spoken = [];
    parts = [];
    onEnd = vi.fn<() => void>();
    onLost = vi.fn<() => void>();
    vi.mocked(window.speechSynthesis.speak).mockImplementation((utterance) => { spoken.push(utterance); });
    owner = await import('./audioOwner');
    player = new (await import('./clipPlayer')).ClipPlayer('rosary');
    player.prepare('en');
    player.prepare('es');
    await pass();
    return () => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    };
});

describe('a prayer with recordings', () => {
    it('is said clip by clip, with silence between them, and tells which part is heard', async () => {
        const creed = phrasesOf(3)[0];
        say(creed);
        await pass();
        const heard: string[] = [];
        while (onEnd.mock.calls.length === 0) {
            expect(now(), 'one at a time').toHaveLength(1);
            expect(FakeAudio.background!.paused, 'silence under it, so that a locked phone goes on').toBe(false);
            heard.push(now()[0]);
            FakeAudio.playing[0].end();
            await pass(100);
            expect(now(), 'a short silence').toEqual([]);
            await pass(400);
        }
        expect(heard.join(' ')).toBe(creed.text);
        expect(heard.length).toBeGreaterThan(1);
        expect(parts.map((part) => creed.text.slice(part!.from, part!.to))).toEqual(heard);
        expect(spoken).toEqual([]);
    });

    it('has the next one loaded in the other element before it is needed', async () => {
        const [call, answer] = phrasesOf(FIRST_HAIL_MARY);
        say(call, { upcoming: [answer, ...phrasesOf(FIRST_HAIL_MARY + 1)] });
        await pass();
        const [first] = FakeAudio.playing;
        const second = FakeAudio.all.find((audio) => audio !== first && !audio.loop)!;
        expect(wordsAt(second.src)).toBe(answer.text);
        first.end();
        await pass(400);
        expect(onEnd).toHaveBeenCalledTimes(1);
        say(answer);
        await pass();
        expect(FakeAudio.playing).toEqual([second]);
    });

    it.each([[0.85, 1], [1, 1 / 0.85], [0.7, 0.7 / 0.85], [1.5, 1.5 / 0.85], [0.5, 0.5 / 0.85]])('at the speed %f it is played at %f, without another pitch', async (rate, played) => {
        say(phrasesOf(FIRST_HAIL_MARY)[0], { rate });
        await pass();
        expect(FakeAudio.playing[0].playbackRate).toBeCloseTo(played);
        expect(FakeAudio.playing[0].preservesPitch).toBe(true);
    });

    it('stops at once, and nothing goes on by itself', async () => {
        say(phrasesOf(3)[0]);
        await pass();
        FakeAudio.playing[0].end();
        player.stop();
        await pass(60_000);
        expect(FakeAudio.all.every(({ paused }) => paused)).toBe(true);
        expect(onEnd).not.toHaveBeenCalled();
        expect(onLost).not.toHaveBeenCalled();
    });

    it('is kept on the device, and not asked for a second time', async () => {
        const [call] = phrasesOf(FIRST_HAIL_MARY);
        say(call);
        await pass();
        const { length } = sound.asked;
        say(call);
        await pass();
        expect(sound.asked).toHaveLength(length);
        expect([...sound.kept.keys()].map(wordsAt)).toContain(call.text);
    });

    it('fetches ten recordings ahead, but only one for someone who saves data', async () => {
        const upcoming = Array.from({ length: 12 }, (_, step) => phrasesOf(step)).flat();
        const clips = () => sound.asked.filter((url) => url.endsWith('.m4a')).length;
        vi.stubGlobal('navigator', { ...navigator, connection: { saveData: true } });
        say(phrasesOf(87)[1], { upcoming });
        await pass();
        expect(clips()).toBe(2);
        vi.unstubAllGlobals();
    });
});

describe('when a recording cannot be played', () => {
    const [call, answer] = phrasesOf(FIRST_HAIL_MARY);
    const isCall = (url: string) => wordsAt(url) === call.text;

    it.each(['missing', 'start page', 'offline'] as const)('%s: the voice of the phone says that part, and the next one is recorded again', async (answered) => {
        sound.state.answer = (url) => (isCall(url) ? answered : 'ok');
        say(call);
        await pass();
        expect(spoken.map(({ text }) => text.replace(/\u200B/g, '').trim())).toEqual([call.text]);
        expect(parts).toEqual([null]);
        spoken[0].onend?.(new Event('end') as SpeechSynthesisEvent);
        await pass(400);
        expect(onEnd).toHaveBeenCalledTimes(1);
        say(answer);
        await pass();
        expect(now()).toEqual([answer.text]);
        expect(spoken).toHaveLength(1);
    });

    it('it does not come within four seconds: the phone says it, and the next one is not waited for as long', async () => {
        sound.state.answer = () => 'never';
        say(call);
        await pass(3_900);
        expect(spoken).toEqual([]);
        await pass(200);
        expect(spoken).toHaveLength(1);
        spoken[0].onend?.(new Event('end') as SpeechSynthesisEvent);
        await pass(400);
        say(answer);
        await pass(600);
        expect(spoken).toHaveLength(2);
    });

    it('it is damaged: the phone says it, and it is fetched again the next time', async () => {
        say(call);
        await pass();
        expect([...sound.kept.keys()].some(isCall)).toBe(true);
        FakeAudio.playing[0].onerror?.();
        await pass();
        expect(spoken).toHaveLength(1);
        expect([...sound.kept.keys()].some(isCall)).toBe(false);
    });

    it('it never ends: the phone says it', async () => {
        say(call);
        await pass(60_000);
        expect(spoken).toHaveLength(1);
    });

    it('nothing of it was recorded: one voice says all of it', async () => {
        say({ id: 'intro', text: 'The Joyful Mysteries. A text of today.', voice: 'female' });
        await pass();
        expect(now()).toEqual([]);
        expect(spoken).toHaveLength(1);
    });

    it('while the phone is locked, three such parts in a row stop the prayer: nobody may have heard them', async () => {
        hide(true);
        sound.state.answer = () => 'missing';
        for (let part = 1; part <= 2; part++) {
            say(call);
            await pass();
            expect(spoken).toHaveLength(part);
            spoken[part - 1].onend?.(new Event('end') as SpeechSynthesisEvent);
            await pass(400);
        }
        expect(onLost).not.toHaveBeenCalled();
        say(call);
        await pass();
        expect(onLost).toHaveBeenCalledTimes(1);
        expect(spoken).toHaveLength(2);
    });
});

describe('an intention', () => {
    const intention: Phrase = { id: 'intention-1', text: 'For Maria', voice: 'female', isPrivate: true };

    it('is said by the phone, and left out at once while the phone is locked', async () => {
        say(intention);
        await pass();
        expect(spoken.map(({ text }) => text.replace('\u200B ', ''))).toEqual(['For Maria']);
        expect(onEnd).not.toHaveBeenCalled();
        player.stop();
        hide(true);
        say(intention);
        await pass();
        expect(spoken).toHaveLength(1);
        expect(onEnd).toHaveBeenCalledOnce();
        expect(onLost).not.toHaveBeenCalled();
    });
});

describe('the sound belongs to one part of the app', () => {
    it('someone else speaks: the recording stops, and the prayer is told', async () => {
        say(phrasesOf(FIRST_HAIL_MARY)[0]);
        await pass();
        owner.requestAudio('ai-chat', { onLost: vi.fn() });
        expect(FakeAudio.all.every(({ paused }) => paused)).toBe(true);
        expect(onLost).toHaveBeenCalledTimes(1);
    });

    it.each(['the recording', 'the silence between two'])('the phone stops %s, for a call: the prayer is told once', async (which) => {
        say(phrasesOf(3)[0]);
        await pass();
        const [clip] = FakeAudio.playing;
        if (which === 'the recording') clip.pause();
        else {
            clip.end();
            FakeAudio.background!.pause();
        }
        expect(onLost).toHaveBeenCalledTimes(1);
    });
});

it('without the list of recordings the phone says everything, and the list is asked for again after half a minute', async () => {
    vi.resetModules();
    sound = installFakeSound();
    sound.state.answer = () => 'offline';
    player = new (await import('./clipPlayer')).ClipPlayer('rosary');
    const [call, answer] = phrasesOf(FIRST_HAIL_MARY);
    const lists = () => sound.asked.filter((url) => url.endsWith('manifest.json')).length;
    for (const phrase of [call, answer]) {
        say(phrase);
        await pass();
    }
    expect(spoken).toHaveLength(2);
    expect(lists()).toBe(1);
    sound.state.answer = () => 'ok';
    await pass(31_000);
    say(call);
    await pass();
    expect(lists()).toBe(2);
    expect(now()).toEqual([call.text]);
});

it('with the voices of the phone chosen, no recording is played or fetched', async () => {
    const { length } = sound.asked;
    player.setRecorded(false);
    say(phrasesOf(87)[0]);
    await pass();
    expect(spoken[0]).toMatchObject({ rate: 1, lang: 'en-US' });
    expect(FakeAudio.all).toEqual([]);
    expect(sound.asked).toHaveLength(length);
});

describe('the silence for meditation', () => {
    const rest = (upcoming: Phrase[] = []) => player.rest(30, { language: 'en', upcoming: () => upcoming }, { onEnd, onLost });
    /** The silence itself. The one under the prayer is another element. */
    const silence = () => FakeAudio.all.find((audio) => !audio.paused && !audio.loop && audio.src.includes('silence') && audio.onended);

    it('is played like a recording, so that a locked phone does not notice, and needs no timer', async () => {
        const [call, answer] = phrasesOf(FIRST_HAIL_MARY);
        say(call);
        await pass();
        FakeAudio.playing[0].end();
        await pass(400);
        onEnd.mockClear();
        hide(true);
        rest([answer]);
        await pass();
        expect(silence()).toBeDefined();
        expect(FakeAudio.background!.paused).toBe(false);
        expect(FakeAudio.all.some((audio) => audio.paused && wordsAt(audio.src) === answer.text), 'what comes next is loaded').toBe(true);
        await pass(29_000);
        expect(onEnd).not.toHaveBeenCalled();
        silence()!.end();
        expect(onEnd).toHaveBeenCalledTimes(1);
        say(answer);
        await pass();
        expect(now()).toEqual([answer.text]);
        expect(spoken).toEqual([]);
    });

    it('goes on also when the phone does not tell that it is over', async () => {
        rest();
        await pass(32_000);
        expect(onEnd).not.toHaveBeenCalled();
        await pass(1_500);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });

    it('stops at once, and is told when a call interrupts it', async () => {
        rest();
        await pass();
        player.stop();
        await pass(60_000);
        expect(onEnd).not.toHaveBeenCalled();
        rest();
        await pass();
        silence()!.pause();
        expect(onLost).toHaveBeenCalledTimes(1);
        await pass(60_000);
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('with the voices of the phone it is a simple pause', async () => {
        player.setRecorded(false);
        rest();
        await pass(29_900);
        expect(onEnd).not.toHaveBeenCalled();
        await pass(200);
        expect(onEnd).toHaveBeenCalledTimes(1);
        rest();
        player.stop();
        await pass(60_000);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });
});
