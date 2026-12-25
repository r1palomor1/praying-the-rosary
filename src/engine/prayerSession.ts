/**
 * One prayer being prayed: where it is, and what is said. The prayer screen and
 * quick play show and control the same session, so they can never disagree.
 *
 * It knows nothing of React, of the browser's speech, or of storage. What it
 * needs is given to it, which is also how the tests pray a whole Rosary at once.
 */
import type { Language, MysterySetType } from '../types';

/** Sacred Prayers join in Phase 3.1. */
export type PrayerId = MysterySetType;

export interface Phrase {
    /** The same in both languages, so that a change of language keeps the place. */
    id: string;
    text: string;
    voice: 'female' | 'male';
    /** Only when it is not said at the person's own speed. */
    rate?: number;
    /** Silence after it, in milliseconds. */
    pauseAfter?: number;
    /** Where it begins in the text on screen. Missing when that text does not contain it. */
    startsAt?: number;
    /** The row of a litany. */
    row?: number;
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
    rate: number;
    /** It follows at once what was just said. */
    continues: boolean;
}

export interface AudioPlayer {
    /** Says one phrase, then calls `onEnd`. `onLost`: something else in the app began to speak. */
    say(phrase: Phrase, options: PhraseOptions, events: { onEnd: () => void; onLost: () => void }): void;
    /** After this, neither `onEnd` nor `onLost` is called any more. */
    stop(): void;
}

export interface SessionServices {
    player: AudioPlayer;
    openScript(prayerId: PrayerId, language: Language): PrayerScript;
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
}

const PAUSE_BETWEEN_PRAYERS = 500;

export class PrayerSession {
    private readonly services: SessionServices;
    private state: SessionState = { prayerId: null, stepIndex: 0, status: 'idle', phraseIndex: 0, part: 'prayers' };
    private readonly listeners = new Set<() => void>();
    private language: Language;
    private rate: number;
    private script: PrayerScript | null = null;
    private phrases: Phrase[] = [];
    /** Changes whenever the audio stops, so that nothing from before goes on. */
    private run = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private saysBlessing = true;

    constructor(services: SessionServices, language: Language, rate: number) {
        this.services = services;
        this.language = language;
        this.rate = rate;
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
        this.script = this.services.openScript(prayerId, this.language);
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
    play({ intro }: { intro?: string } = {}): void {
        const { prayerId, stepIndex, part } = this.state;
        if (!prayerId || (this.isPlaying && part !== 'intro')) return;
        this.silence();

        if (stepIndex >= this.totalSteps - 1) {
            this.finish(true);
        } else if (intro) {
            this.change({ status: 'playing', part: 'intro' });
            this.say({ id: 'intro', text: intro, voice: 'female' }, false, () => {
                this.change({ part: 'prayers' });
                this.sayPhrase(false);
            });
        } else {
            this.change({ status: 'playing', part: 'prayers' });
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
        const { prayerId } = this.state;
        if (!prayerId) return;
        this.script = this.services.openScript(prayerId, language);
        this.loadPhrases();
    }

    /** The next phrase is said at the new speed. */
    setRate(rate: number): void {
        this.rate = rate;
    }

    /** While the prayer screen is open: the completion screen, which follows, speaks itself. */
    leaveBlessingToScreen(leave: boolean): void {
        this.saysBlessing = !leave;
    }

    // ─── What happens by itself ────────────────────────────────────────────

    private change(change: Partial<SessionState>): void {
        this.state = { ...this.state, ...change };
        for (const listener of [...this.listeners]) listener();
    }

    private silence(): void {
        this.run++;
        clearTimeout(this.timer);
        this.services.player.stop();
    }

    private say(phrase: Phrase, continues: boolean, onSaid: () => void): void {
        const run = ++this.run;
        const { language, rate } = this;
        this.services.player.say(phrase, { language, rate: phrase.rate ?? rate, continues }, {
            onEnd: () => { if (run === this.run) onSaid(); },
            onLost: () => { if (this.isPlaying) this.pause(); },
        });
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
                this.endStep();
                return;
            }
            this.change({ phraseIndex: this.state.phraseIndex + 1 });
            this.sayPhrase(true);
        }));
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
        this.change({ stepIndex, phraseIndex: 0, part: 'prayers', ...change });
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

    /** After a change of language: the same phrase in the other one. */
    private loadPhrases(): void {
        const id = this.phrase?.id;
        this.phrases = this.script?.phrases(this.state.stepIndex) ?? [];
        const phraseIndex = Math.max(0, this.phrases.findIndex((phrase) => phrase.id === id));
        this.change({ phraseIndex });
    }
}
