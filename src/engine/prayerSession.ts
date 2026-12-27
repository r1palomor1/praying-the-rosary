/**
 * One prayer being prayed: where it is, and what is said. The prayer screen and
 * quick play show and control the same session, so they can never disagree.
 *
 * It knows nothing of React, of the browser's speech, or of storage. What it
 * needs is given to it, which is also how the tests pray a whole Rosary at once.
 */
import type { Announcement, Language, MysterySetType } from '../types';

/** Sacred Prayers join in Phase 3.1. */
export type PrayerId = MysterySetType;

/** The parts of an announced mystery, in the order in which they are shown and said. */
export type AnnouncementPart = 'title' | 'reference' | 'scripture' | 'heading' | 'reflection' | 'fruit';

export interface Phrase {
    /** The same in both languages, so that a change of language keeps the place. */
    id: string;
    /** As it is on screen. */
    text: string;
    /** What the voice says, when that is not the same: "Luke, chapter 1" for "Luke 1:26-28". */
    say?: string;
    /** Only in the announcement of a mystery. */
    part?: AnnouncementPart;
    voice: 'female' | 'male';
    /** Only when it is not said at the person's own speed. */
    rate?: number;
    /** Silence after it, in milliseconds. */
    pauseAfter?: number;
    /** Where it begins in the text on screen. Missing when that text does not contain it. */
    startsAt?: number;
    /** The row of a litany. */
    row?: number;
    /** Someone's own words. Only a voice of this device says them, and nobody writes them down. A locked phone leaves them out. */
    isPrivate?: boolean;
}

/** An intention that is read aloud. */
export interface SpokenIntention {
    id: string;
    text: string;
}

/** The words of one prayer in one language. */
export interface PrayerScript {
    totalSteps: number;
    phrases(stepIndex: number): Phrase[];
    /** Said after the last prayer, unless the screen that follows does it. */
    blessing: string;
}

export interface PhraseOptions {
    language: Language;
    /** The person's own speed. A phrase may have another one for the voice of the phone. */
    rate: number;
    /** It follows at once what was just said. */
    continues: boolean;
    /** What will be said after it, so that it can be made ready. */
    upcoming?: () => Phrase[];
}

/** A part of what is said, counted in letters. */
export interface SpokenPart {
    from: number;
    to: number;
}

export interface PlayerEvents {
    onEnd: () => void;
    /** Something else in the app began to speak, or the phone stopped the sound. */
    onLost: () => void;
    /** This part of a recording begins now. Null: the voice of the phone, which does not tell where it is. */
    onPart?: (part: SpokenPart | null) => void;
}

export interface AudioPlayer {
    /** Says one phrase, then calls `onEnd`. */
    say(phrase: Phrase, options: PhraseOptions, events: PlayerEvents): void;
    /** Says nothing for so many seconds, then calls `onEnd`. A locked phone must not notice. */
    rest(seconds: number, options: Pick<PhraseOptions, 'language' | 'upcoming'>, events: Pick<PlayerEvents, 'onEnd' | 'onLost'>): void;
    /** After this, neither `onEnd` nor `onLost` is called any more. */
    stop(): void;
}

export interface SessionServices {
    player: AudioPlayer;
    openScript(prayerId: PrayerId, language: Language, announcement: Announcement, intentions: readonly SpokenIntention[]): PrayerScript;
    /** Where this prayer was left today. */
    loadStep(prayerId: PrayerId): number;
    saveStep(prayerId: PrayerId, stepIndex: number, language: Language): void;
    /** The last prayer has ended. Called before anything else is said or shown. */
    onFinished(prayerId: PrayerId): void;
}

export interface SessionState {
    prayerId: PrayerId | null;
    stepIndex: number;
    status: 'idle' | 'playing' | 'paused' | 'complete';
    phraseIndex: number;
    /** What is being said: the introduction before the first prayer, the prayers, or the closing blessing. */
    part: 'intro' | 'prayers' | 'blessing';
    /** A recording is heard, which also goes on while the phone is locked. */
    isRecorded: boolean;
    /** The part of the present phrase that is heard now. Only known for a recording. */
    spoken: SpokenPart | null;
    /** The silence for meditation after a mystery was announced, and when it began. */
    silence: { seconds: number; since: number } | null;
}

const PAUSE_BETWEEN_PRAYERS = 500;

/** Enough phrases for the player to look ahead. */
const UPCOMING = 10;

export class PrayerSession {
    private readonly services: SessionServices;
    private state: SessionState = { prayerId: null, stepIndex: 0, status: 'idle', phraseIndex: 0, part: 'prayers', isRecorded: false, spoken: null, silence: null };
    private readonly listeners = new Set<() => void>();
    private language: Language;
    private rate: number;
    private announcement: Announcement;
    private script: PrayerScript | null = null;
    private phrases: Phrase[] = [];
    /** Changes whenever the audio stops, so that nothing from before goes on. */
    private run = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private saysBlessing = true;
    private meditationSilence = 0;
    private intentions: readonly SpokenIntention[] = [];

    constructor(services: SessionServices, language: Language, rate: number, announcement: Announcement = 'standard') {
        this.services = services;
        this.language = language;
        this.rate = rate;
        this.announcement = announcement;
    }

    readonly getState = (): SessionState => this.state;

    readonly subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    get isPlaying(): boolean {
        return this.state.status === 'playing';
    }

    /** What is being said, or will be said first. */
    get phrase(): Phrase | undefined {
        return this.phrases[this.state.phraseIndex];
    }

    get totalSteps(): number {
        return this.script?.totalSteps ?? 0;
    }

    /**
     * Chooses the prayer and goes to where it was left today. While that prayer is
     * being said, nothing changes. Nothing is stored either.
     */
    open(prayerId: PrayerId): void {
        if (this.isPlaying && this.state.prayerId === prayerId) return;
        this.silence();
        const isSame = this.state.prayerId === prayerId;
        this.script = this.openScript(prayerId);
        const stepIndex = Math.min(Math.max(0, this.services.loadStep(prayerId)), this.totalSteps - 1);
        // The place within a prayer is only known here, not in storage.
        if (isSame && stepIndex === this.state.stepIndex && this.state.status !== 'complete') {
            this.loadPhrases();
            return;
        }
        this.phrases = this.script.phrases(stepIndex);
        this.change({ prayerId, stepIndex, phraseIndex: 0, part: 'prayers', status: stepIndex === this.totalSteps - 1 ? 'complete' : 'idle' });
    }

    /** What is stored was changed by something else: a reset, its undo, or an import. */
    reload(): void {
        const { prayerId } = this.state;
        this.silence();
        this.state = { ...this.state, prayerId: null };
        if (prayerId) this.open(prayerId);
    }

    /** Call it in the tap itself: some phones only speak then. With `intro`, that is said before the first prayer. */
    play({ intro }: { intro?: Phrase } = {}): void {
        const { prayerId, stepIndex, part } = this.state;
        if (!prayerId || (this.isPlaying && part !== 'intro')) return;
        this.silence();

        if (stepIndex >= this.totalSteps - 1) {
            this.finish(true);
        } else if (intro) {
            this.change({ status: 'playing', part: 'intro' });
            this.say(intro, false, () => {
                this.change({ part: 'prayers', spoken: null });
                this.sayPhrase(false);
            });
        } else {
            this.change({ status: 'playing', part: 'prayers', spoken: null });
            this.sayPhrase(false);
        }
    }

    /** Keeps the place, also within a long prayer. */
    pause(): void {
        if (!this.isPlaying) return;
        this.silence();
        this.change({ part: 'prayers', status: this.state.stepIndex >= this.totalSteps - 1 ? 'complete' : 'paused' });
    }

    /** Goes on with the phrase that was interrupted. */
    resume(): void {
        if (this.state.status === 'paused') this.play();
    }

    /** Stops for good. The next time, the present prayer begins again. */
    stop(): void {
        this.silence();
        if (this.state.status === 'complete') return;
        this.change({ status: 'idle', phraseIndex: 0, part: 'prayers' });
    }

    /** Stops the audio, as it always has, and shows the next prayer. */
    next(): void {
        this.goTo(this.state.stepIndex + 1);
    }

    previous(): void {
        this.goTo(this.state.stepIndex - 1);
    }

    goTo(stepIndex: number): void {
        if (!this.state.prayerId || stepIndex < 0 || stepIndex >= this.totalSteps) return;
        this.silence();
        const isLast = stepIndex === this.totalSteps - 1;
        this.moveTo(stepIndex, isLast ? {} : { status: 'paused' });
        if (isLast) this.finish(false);
    }

    /** The next phrase is said in the new language. */
    setLanguage(language: Language): void {
        if (language === this.language) return;
        this.language = language;
        this.loadPhrases();
    }

    /** How much is said at each mystery. The voice finishes its phrase and goes on from there. */
    setAnnouncement(announcement: Announcement): void {
        if (announcement === this.announcement) return;
        this.announcement = announcement;
        this.loadPhrases();
    }

    /** The next phrase is said at the new speed. */
    setRate(rate: number): void {
        this.rate = rate;
    }

    /** In seconds, after the next mystery that is announced. */
    setMeditationSilence(seconds: number): void {
        this.meditationSilence = seconds;
    }

    /** Those that are read aloud at the prayer of intentions. The voice goes on from where it is. */
    setIntentions(intentions: readonly SpokenIntention[]): void {
        if (JSON.stringify(intentions) === JSON.stringify(this.intentions)) return;
        this.intentions = intentions;
        this.loadPhrases();
    }

    /** The phone was locked. While an intention is being read, the next prayer begins at once. Returns whether that was so. */
    skipIntentions(): boolean {
        if (!this.isPlaying || !this.phrase?.isPrivate) return false;
        this.silence();
        this.moveTo(this.state.stepIndex + 1);
        this.sayPhrase(false);
        return true;
    }

    /** The voice goes on at once with the next prayer. */
    skipSilence(): void {
        if (!this.isPlaying || !this.state.silence) return;
        this.silence();
        this.moveTo(this.state.stepIndex + 1);
        this.sayPhrase(false);
    }

    /** While the prayer screen is open: the completion screen, which follows, speaks itself. */
    leaveBlessingToScreen(leave: boolean): void {
        this.saysBlessing = !leave;
    }

    // ─── What happens by itself ────────────────────────────────────────────

    private openScript(prayerId: PrayerId): PrayerScript {
        return this.services.openScript(prayerId, this.language, this.announcement, this.intentions);
    }

    private change(change: Partial<SessionState>): void {
        this.state = { ...this.state, ...('phraseIndex' in change && { spoken: null }), ...change };
        for (const listener of [...this.listeners]) listener();
    }

    private silence(): void {
        this.run++;
        clearTimeout(this.timer);
        // Whoever stops the audio also changes the state
        if (this.state.silence) this.state = { ...this.state, silence: null };
        this.services.player.stop();
    }

    private say(phrase: Phrase, continues: boolean, onSaid: () => void): void {
        const run = ++this.run;
        const { language, rate } = this;
        this.services.player.say(phrase, { language, rate, continues, upcoming: () => this.upcoming() }, {
            onEnd: () => { if (run === this.run) onSaid(); },
            onLost: () => { if (this.isPlaying) this.pause(); },
            onPart: (spoken) => { if (run === this.run) this.change({ spoken, isRecorded: spoken !== null }); },
        });
    }

    private upcoming(): Phrase[] {
        const { stepIndex, phraseIndex, part } = this.state;
        const phrases = this.phrases.slice(part === 'intro' ? phraseIndex : phraseIndex + 1);
        for (let step = stepIndex + 1; phrases.length < UPCOMING && step < this.totalSteps - 1; step++) phrases.push(...this.script!.phrases(step));
        return phrases;
    }

    private wait(milliseconds: number, then: () => void): void {
        if (milliseconds <= 0) {
            then();
            return;
        }
        const run = this.run;
        this.timer = setTimeout(() => { if (run === this.run) then(); }, milliseconds);
    }

    private sayPhrase(continues: boolean): void {
        const { phrase } = this;
        if (!phrase) {
            this.endStep();
            return;
        }
        this.say(phrase, continues, () => this.wait(phrase.pauseAfter ?? 0, () => {
            if (this.state.phraseIndex + 1 >= this.phrases.length) {
                // Only an announced mystery has parts
                if (phrase.part && this.meditationSilence > 0) this.meditate(this.meditationSilence);
                else this.endStep();
                return;
            }
            this.change({ phraseIndex: this.state.phraseIndex + 1 });
            this.sayPhrase(true);
        }));
    }

    private meditate(seconds: number): void {
        const run = ++this.run;
        this.change({ spoken: null, silence: { seconds, since: Date.now() } });
        this.services.player.rest(seconds, { language: this.language, upcoming: () => this.upcoming() }, {
            onEnd: () => { if (run === this.run) this.endStep(); },
            onLost: () => { if (this.isPlaying) this.pause(); },
        });
    }

    private endStep(): void {
        const next = this.state.stepIndex + 1;
        this.moveTo(next);
        if (next >= this.totalSteps - 1) this.finish(this.saysBlessing);
        else this.wait(PAUSE_BETWEEN_PRAYERS, () => this.sayPhrase(false));
    }

    private moveTo(stepIndex: number, change: Partial<SessionState> = {}): void {
        const { prayerId } = this.state;
        if (!prayerId || !this.script) return;
        this.phrases = this.script.phrases(stepIndex);
        this.services.saveStep(prayerId, stepIndex, this.language);
        this.change({ stepIndex, phraseIndex: 0, part: 'prayers', silence: null, ...change });
    }

    private finish(withBlessing: boolean): void {
        const { prayerId } = this.state;
        if (!prayerId || !this.script) return;
        this.services.onFinished(prayerId);
        if (!withBlessing) {
            this.change({ status: 'complete', part: 'prayers' });
            return;
        }
        this.change({ status: 'playing', part: 'blessing' });
        this.say({ id: 'blessing', text: this.script.blessing, voice: 'female' }, false, () => {
            this.services.player.stop();
            this.change({ status: 'complete', part: 'prayers' });
        });
    }

    /** After a change of language or of a setting: the same phrase, or the last one before it that is still said. */
    private loadPhrases(): void {
        const { prayerId, stepIndex, phraseIndex } = this.state;
        if (!prayerId) return;
        const before = this.phrase;
        const said = this.phrases.slice(0, phraseIndex + 1).map(({ id }) => id);
        this.script = this.openScript(prayerId);
        this.phrases = this.script.phrases(stepIndex);
        const ids = this.phrases.map(({ id }) => id);
        const last = said.reverse().find((id) => ids.includes(id));
        const place = last === undefined ? 0 : ids.indexOf(last);
        const isSame = this.phrases[place]?.id === before?.id && this.phrases[place]?.text === before?.text;
        this.change({ phraseIndex: place, spoken: isSame ? this.state.spoken : null });
    }
}
