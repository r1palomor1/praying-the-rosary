import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordRosaryCompletion } from '../services/completions';
import type { Language, MysterySetType } from '../types';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { savePrayerProgress, todaysStep } from '../utils/storage';
import { PrayerSession, type AudioPlayer, type Phrase, type PhraseOptions, type PlayerEvents } from './prayerSession';
import { openRosaryScript, rosaryIntro } from './rosaryScript';

/** Remembers what it was asked to say. A test decides when each phrase ends. */
class FakePlayer implements AudioPlayer {
    said: (Phrase & PhraseOptions)[] = [];
    rests: number[] = [];
    stops = 0;
    private events: PlayerEvents | null = null;

    say(phrase: Phrase, options: PhraseOptions, events: PlayerEvents) {
        this.said.push({ ...options, ...phrase });
        this.events = events;
    }
    stop() {
        this.stops++;
        this.events = null;
    }
    get last() { return this.said[this.said.length - 1]; }
    get isSpeaking() { return this.events !== null; }
    /** The phrase ends, and the silence after it passes. */
    end() {
        const events = this.events;
        this.events = null;
        events?.onEnd();
        vi.runOnlyPendingTimers();
    }
    rest(seconds: number, _options: unknown, events: PlayerEvents) {
        this.rests.push(seconds);
        this.events = events;
    }
    lose() { this.events?.onLost(); }
    hear(part: { from: number; to: number } | null) { this.events?.onPart?.(part); }
}

const LAST = 91;
const INTRO: Phrase = { id: 'intro', text: 'Welcome', voice: 'female' };
let player: FakePlayer;
let session: PrayerSession;
const state = () => session.getState();
const history = () => JSON.parse(localStorage.getItem('rosary_prayer_history') ?? '[]');
const at = (stepIndex: number, mysteryType: MysterySetType = 'glorious') => savePrayerProgress({ mysteryType, currentStepIndex: stepIndex, language: 'en' });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T10:00:00'));
    player = new FakePlayer();
    session = new PrayerSession({
        player,
        openScript: openRosaryScript,
        loadStep: todaysStep,
        saveStep: (mysteryType, currentStepIndex, language) => savePrayerProgress({ mysteryType, currentStepIndex, language }),
        onFinished: (mysteryType) => recordRosaryCompletion(mysteryType),
    }, 'en', 0.85);
    return () => vi.useRealTimers();
});

describe('intentions that are read aloud', () => {
    const INTENTIONS = [{ id: '2-b', text: 'Peace' }, { id: '1-a', text: 'For Maria' }];
    const PRAYER_OF_INTENTIONS = 5;

    it('follow the prayer of intentions, and then the first mystery is announced', () => {
        at(PRAYER_OF_INTENTIONS);
        session.open('glorious');
        session.setIntentions(INTENTIONS);
        expect(session.totalSteps).toBe(92);
        session.play();
        for (let i = 0; i < 4; i++) player.end();
        expect(player.said.slice(1, 4).map(({ text, isPrivate }) => [text, isPrivate])).toEqual([['Peace', true], ['For Maria', true], ['First Mystery: The Resurrection', undefined]]);
        expect(state().stepIndex).toBe(PRAYER_OF_INTENTIONS + 1);
    });

    it('are left out as soon as the phone is locked: the next prayer begins at once', () => {
        at(PRAYER_OF_INTENTIONS);
        session.setIntentions(INTENTIONS);
        session.open('glorious');
        session.play();
        expect(session.skipIntentions(), 'the prayer itself is not').toBe(false);
        player.end();
        expect(player.last.text).toBe('Peace');
        expect(session.skipIntentions()).toBe(true);
        expect(player.last.text).toBe('First Mystery: The Resurrection');
        expect(state()).toMatchObject({ status: 'playing', stepIndex: PRAYER_OF_INTENTIONS + 1 });
        session.pause();
        expect(session.skipIntentions()).toBe(false);
    });

    it('may change while they are read: nothing is said twice, and the place is kept', () => {
        at(PRAYER_OF_INTENTIONS);
        session.setIntentions(INTENTIONS);
        session.open('glorious');
        session.play();
        player.end();
        session.setIntentions([{ id: '3-c', text: 'New' }, INTENTIONS[0], { id: '1-a', text: 'For Maria and Ana' }]);
        player.end();
        expect(player.last.text).toBe('For Maria and Ana');
        session.setIntentions([]);
        player.end();
        expect(player.said.filter(({ isPrivate }) => isPrivate)).toHaveLength(2);
    });

    it('change nothing in another prayer, not even the marked words', () => {
        at(12);
        session.open('glorious');
        session.play();
        player.hear({ from: 0, to: 20 });
        session.setIntentions(INTENTIONS);
        expect(state()).toMatchObject({ stepIndex: 12, phraseIndex: 0, spoken: { from: 0, to: 20 }, status: 'playing' });
        expect(player.said).toHaveLength(1);
        expect(player.last.upcoming!().some(({ isPrivate }) => isPrivate)).toBe(false);
    });
});

describe('recordings', () => {
    it('tell which part is heard, until the next phrase begins', () => {
        at(12);
        session.open('glorious');
        session.play();
        expect(state()).toMatchObject({ isRecorded: false, spoken: null });
        player.hear({ from: 0, to: 20 });
        expect(state()).toMatchObject({ isRecorded: true, spoken: { from: 0, to: 20 } });
        player.end();
        expect(state(), 'between two phrases it is still a recorded prayer').toMatchObject({ phraseIndex: 1, isRecorded: true, spoken: null });
        player.hear(null);
        expect(state()).toMatchObject({ isRecorded: false, spoken: null });
    });

    it('are announced to the player before they are needed, also in the next prayers and up to the last one', () => {
        at(12);
        session.open('glorious');
        session.play();
        const upcoming = player.last.upcoming!();
        expect(upcoming.length).toBeGreaterThanOrEqual(10);
        expect(upcoming.slice(0, 2).map(({ id }) => id)).toEqual(['answer', 'call']);
        session.goTo(90);
        session.play();
        expect(player.last.upcoming!()).toEqual([]);
        session.goTo(0);
        session.play({ intro: rosaryIntro('glorious', 'en').phrase });
        expect(player.last.upcoming!()[0].text).toMatch(/^By the sign/);
    });
});

describe('a whole Rosary', () => {
    it('is said from the first prayer to the blessing, with a change of language, a pause and Next on the way', () => {
        session.open('glorious');
        session.play();
        const steps = new Set([0]);
        const stop = session.subscribe(() => steps.add(state().stepIndex));
        const sayUntil = (stepIndex: number) => { while (state().stepIndex < stepIndex) player.end(); };

        sayUntil(10);
        // The language changes while a prayer is being said: the next phrase is in Spanish, at the same place.
        expect(player.last).toMatchObject({ id: 'call', language: 'en' });
        const { text } = player.last;
        session.setLanguage('es');
        expect(player.last.text).toBe(text);
        player.end();
        expect(state().stepIndex).toBe(10);
        expect(player.last).toMatchObject({ id: 'answer', language: 'es', voice: 'male' });
        expect(player.last.text).toMatch(/^Santa María/);

        session.setRate(1.2);
        player.end();
        expect(player.last).toMatchObject({ rate: 1.2, language: 'es' });

        sayUntil(40);
        session.pause();
        expect(state()).toMatchObject({ status: 'paused', stepIndex: 40 });
        const count = player.said.length;
        vi.advanceTimersByTime(60_000);
        expect(player.said).toHaveLength(count);
        session.resume();
        sayUntil(50);

        // Next while playing: the audio stops, as it always has, and the next prayer is shown.
        session.next();
        expect(state()).toMatchObject({ status: 'paused', stepIndex: 51 });
        expect(player.isSpeaking).toBe(false);
        session.play();

        sayUntil(LAST - 1);
        expect(history()).toEqual([]);
        let recordedBefore: unknown;
        const say = player.say.bind(player);
        player.say = (phrase, options, events) => {
            if (phrase.id === 'blessing') recordedBefore = history();
            say(phrase, options, events);
        };
        sayUntil(LAST);
        expect(recordedBefore, 'recorded before the blessing').toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
        expect(state()).toMatchObject({ status: 'playing', part: 'blessing' });
        player.end();
        expect(state()).toMatchObject({ status: 'complete', stepIndex: LAST });
        expect(todaysStep('glorious')).toBe(LAST);
        expect([...steps]).toEqual(Array.from({ length: LAST + 1 }, (_, step) => step));
        stop();
    });

    it.each(['joyful', 'luminous', 'sorrowful', 'glorious'] as const)('%s: every word is said, by the same voices in both languages', (mysteryType) => {
        const words = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');
        const en = openRosaryScript(mysteryType, 'en');
        const es = openRosaryScript(mysteryType, 'es');
        expect(en.totalSteps).toBe(LAST + 1);
        for (let step = 0; step < LAST; step++) {
            const voices = (language: Language) => (language === 'en' ? en : es).phrases(step).map(({ id, voice }) => `${id} ${voice}`);
            // The litany has 63 rows in English and 64 in Spanish, which also says "Madre inmaculada"
            const rows = Math.min(voices('en').length, voices('es').length);
            if (rows > 2) expect(Math.abs(voices('en').length - voices('es').length)).toBeLessThanOrEqual(2);
            else expect(voices('es').length, `step ${step}`).toBe(voices('en').length);
            expect(voices('es').slice(0, rows), `step ${step}`).toEqual(voices('en').slice(0, rows));
            for (const language of ['en', 'es'] as const) {
                const engine = new PrayerFlowEngine(mysteryType, language);
                engine.jumpToStep(step);
                const { type, text, title } = engine.getCurrentStep();
                const said = words((language === 'en' ? en : es).phrases(step).map((phrase) => phrase.text).join(' '));
                if (type === 'litany_of_loreto') expect(said.length).toBeGreaterThan(1000);
                else if (type === 'decade_announcement') {
                    const { scripture, fruit } = engine.getCurrentDecadeInfo()!;
                    expect(said).toBe(words(`${title} ${scripture!.reference} ${scripture!.text} ${language === 'en' ? 'Fruit' : 'Fruto'}: ${fruit}`));
                }
                else expect(said, `step ${step}`).toBe(words(text));
            }
        }
        const twoVoices = Array.from({ length: LAST }, (_, step) => en.phrases(step)).filter((phrases) => phrases.length === 2);
        // In each decade the Our Father, ten Hail Marys, the Glory Be and the Fatima prayer; then three Hail Marys and the Hail Holy Queen.
        expect(twoVoices).toHaveLength(5 * 13 + 4);
    });
});

describe('Next, Previous and the end', () => {
    it('Next at the last prayer finishes without a blessing, and counts', () => {
        at(LAST - 1);
        session.open('glorious');
        session.next();
        expect(state().status).toBe('complete');
        expect(player.said).toEqual([]);
        expect(history()).toHaveLength(1);
        session.next();
        expect(state().stepIndex).toBe(LAST);
    });

    it('leaves the blessing to the screen that follows', () => {
        at(LAST - 1);
        session.open('glorious');
        session.leaveBlessingToScreen(true);
        session.play();
        player.end();
        expect(state().status).toBe('complete');
        expect(player.said.map(({ id }) => id)).toEqual(['call']);
        expect(history()).toHaveLength(1);
    });

    it('Previous stops at the first prayer; opening and pausing store nothing', () => {
        session.open('glorious');
        session.previous();
        session.play();
        session.pause();
        expect(state().stepIndex).toBe(0);
        expect(localStorage.getItem('rosary_prayer_progress_glorious')).toBeNull();
        session.next();
        expect(todaysStep('glorious')).toBe(1);
    });
});

describe('the place is kept', () => {
    it('within the litany: it goes on with the interrupted row', () => {
        const script = openRosaryScript('glorious', 'en');
        const litany = Array.from({ length: LAST }, (_, step) => step).find((step) => script.phrases(step).length > 50)!;
        at(litany);
        session.open('glorious');
        session.play();
        for (let phrase = 0; phrase < 21; phrase++) player.end();
        const interrupted = player.last;
        expect(interrupted).toMatchObject({ rate: 1, row: 10 });
        session.pause();
        session.open('glorious'); // The prayer screen is opened again
        session.play();
        expect(player.last).toMatchObject({ id: interrupted.id, text: interrupted.text });
    });

    it('when something else begins to speak: it waits, and does not go on by itself', () => {
        session.open('glorious');
        session.play();
        player.end();
        player.lose();
        const { stepIndex } = state();
        expect(state().status).toBe('paused');
        vi.advanceTimersByTime(60_000);
        expect(state()).toMatchObject({ status: 'paused', stepIndex });
    });

    it('opening the prayer that is being said changes nothing; another one takes its place', () => {
        at(20);
        at(5, 'joyful');
        session.open('glorious');
        session.play();
        const { stops } = player;
        session.open('glorious');
        expect(player.stops).toBe(stops);
        expect(state()).toMatchObject({ status: 'playing', stepIndex: 20 });
        session.open('joyful');
        expect(player.isSpeaking).toBe(false);
        expect(state()).toMatchObject({ prayerId: 'joyful', status: 'idle', stepIndex: 5 });
    });

    it('a new day begins a new Rosary when it is opened, but one left open overnight goes on', () => {
        at(40);
        session.open('glorious');
        session.play();
        session.pause();
        vi.setSystemTime(new Date('2026-12-24T07:00:00'));
        session.play();
        expect(state()).toMatchObject({ status: 'playing', stepIndex: 40 });
        session.pause();
        session.open('glorious');
        expect(state().stepIndex).toBe(0);
    });

    it('after a reset it starts from what is stored now', () => {
        at(40);
        session.open('glorious');
        session.play();
        localStorage.removeItem('rosary_prayer_progress_glorious');
        session.reload();
        expect(state()).toMatchObject({ status: 'idle', stepIndex: 0 });
        expect(player.isSpeaking).toBe(false);
    });
});

describe('the introduction', () => {
    it('comes before the first prayer', () => {
        session.open('glorious');
        session.play({ intro: INTRO });
        expect(state()).toMatchObject({ status: 'playing', part: 'intro' });
        expect(player.last.text).toBe('Welcome');
        player.hear({ from: 0, to: 7 });
        player.end();
        expect(state(), 'no word of the prayer is marked yet').toMatchObject({ part: 'prayers', stepIndex: 0, spoken: null });
        expect(player.last.id).toBe('call');
    });

    it('makes way when the prayer itself is asked for', () => {
        session.open('glorious');
        session.play({ intro: INTRO });
        player.hear({ from: 0, to: 7 });
        session.play();
        expect(state()).toMatchObject({ status: 'playing', part: 'prayers', spoken: null });
        expect(player.last.id).toBe('call');
    });
});

describe('the silence for meditation', () => {
    /** The first mystery is announced to its end. */
    const announce = (seconds: number) => {
        at(6);
        session.setMeditationSilence(seconds);
        session.open('glorious');
        session.play();
        while (player.last.part !== 'fruit') player.end();
        player.end();
    };

    it('is off at first: the Our Father follows at once', () => {
        announce(0);
        vi.advanceTimersByTime(500); // As between any two prayers
        expect(player.rests).toEqual([]);
        expect(state()).toMatchObject({ stepIndex: 7, status: 'playing', silence: null });
        expect(player.last.id).toBe('call');
    });

    it('follows the announcement, and then the prayer goes on by itself', () => {
        announce(30);
        const said = player.said.length;
        expect(player.rests).toEqual([30]);
        expect(state()).toMatchObject({ stepIndex: 6, status: 'playing', silence: { seconds: 30, since: Date.now() } });
        player.end();
        expect(state()).toMatchObject({ stepIndex: 7, status: 'playing', silence: null });
        expect(player.said.length).toBe(said + 1);
    });

    it('comes five times in a Rosary, and all 92 steps are still prayed once', () => {
        session.setMeditationSilence(15);
        session.open('glorious');
        const steps: number[] = [];
        session.subscribe(() => { if (steps[steps.length - 1] !== state().stepIndex) steps.push(state().stepIndex); });
        session.play();
        for (let i = 0; i < 1000 && state().status === 'playing'; i++) player.end();
        expect(player.rests).toEqual([15, 15, 15, 15, 15]);
        expect(steps).toEqual(Array.from({ length: 92 }, (_, step) => step));
        expect(history()).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
    });

    it('can be skipped, and the voice goes on at once', () => {
        announce(60);
        const said = player.said.length;
        session.skipSilence();
        expect(state()).toMatchObject({ stepIndex: 7, status: 'playing', silence: null });
        expect(player.said.length).toBe(said + 1);
        session.skipSilence();
        expect(state().stepIndex, 'a second tap skips no prayer').toBe(7);
    });

    it('ends when the voice is stopped, and Next stops it as always', () => {
        announce(60);
        session.pause();
        expect(state()).toMatchObject({ stepIndex: 6, status: 'paused', silence: null });
        expect(player.isSpeaking).toBe(false);
        session.play();
        expect(player.last.part, 'the last words, and then the silence again').toBe('fruit');
        player.end();
        expect(state().silence).not.toBeNull();
        session.next();
        expect(state()).toMatchObject({ stepIndex: 7, status: 'paused', silence: null });
    });

    it('ends when something else in the app speaks, or the phone rings', () => {
        announce(60);
        player.lose();
        expect(state()).toMatchObject({ stepIndex: 6, status: 'paused', silence: null });
    });

    it('stays the same silence when the language changes meanwhile', () => {
        announce(60);
        const { silence } = state();
        session.setLanguage('es');
        expect(state()).toMatchObject({ silence, status: 'playing' });
        player.end();
        expect(player.last.text).toMatch(/^Padre nuestro/i);
    });
});

it('the announcement of a mystery can be made shorter or longer while it is being said', () => {
    session = new PrayerSession({ player, openScript: openRosaryScript, loadStep: () => 6, saveStep: () => {}, onFinished: () => {} }, 'en', 0.85, 'full');
    session.open('glorious');
    session.play();
    const said = () => player.last.part;
    for (const part of ['title', 'reference', 'scripture', 'heading', 'reflection'] as const) {
        expect(said()).toBe(part);
        if (part !== 'reflection') player.end();
    }
    // The meditation is being said. It is heard to its end, and then the fruit, but nothing again.
    session.setAnnouncement('standard');
    expect(said()).toBe('reflection');
    player.end();
    expect(said()).toBe('fruit');
    session.setLanguage('es');
    expect(session.phrase).toMatchObject({ part: 'fruit', text: 'Fruto: Fe' });
    player.end();
    expect(state().stepIndex).toBe(7);

    session.goTo(6);
    session.setAnnouncement('short');
    session.play();
    expect(said()).toBe('title');
    player.end();
    expect(said()).toBe('fruit');
});

it('the fruit is announced at every second Hail Mary, and turning it on keeps the place', () => {
    const script = openRosaryScript('glorious', 'en');
    const first = Array.from({ length: LAST }, (_, step) => step).find((step) => script.phrases(step)[0].text.startsWith('Hail Mary') && step > 7)!;
    localStorage.setItem('announce_fruit_in_decades', 'true');
    const fruits = Array.from({ length: 10 }, (_, bead) => script.phrases(first + bead)[0].id === 'fruit');
    expect(fruits).toEqual([true, false, true, false, true, false, true, false, true, false]);
    expect(script.phrases(first)[0].text).toMatch(/^Meditating on /);

    localStorage.removeItem('announce_fruit_in_decades');
    at(first);
    session.open('glorious');
    session.play();
    player.end();
    expect(player.last.id).toBe('answer');
    localStorage.setItem('announce_fruit_in_decades', 'true');
    session.setLanguage('es');
    player.end();
    expect(state().stepIndex).toBe(first + 1);
});
