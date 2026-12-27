import type { Phrase, PhraseOptions, PlayerEvents } from '../engine/prayerSession';
import type { Language } from '../types';
import type { AudioToken } from './audioOwner';
import { clipsOf } from './clips';
import { forgetSound, getReady, isListKnown, loadRecordings, recordingOf, soundOf, type Recording } from './recordings';
import { SpeechPlayer } from './speechPlayer';

/** The speed in the settings at which a recording is heard as it was made. It is the one the app starts with. */
const RECORDED_AT = 0.85;

/** Silences in milliseconds, at the speed of the recording. */
const PAUSE = { sentence: 400, call: 150, answer: 350, announcement: 600, prayer: 400 };

/** How many clips are fetched before they are needed. */
const AHEAD = 10;

/** So many parts in a row that the locked phone probably did not say. */
const MAX_UNHEARD = 3;

/** The silence after a phrase, together with the one that the prayer itself has there. */
function pauseAfter({ row, voice, part, pauseAfter: own = 0 }: Phrase): number {
    const wanted = row !== undefined ? (voice === 'female' ? PAUSE.call : PAUSE.answer) : part ? PAUSE.announcement : PAUSE.prayer;
    return Math.max(0, wanted - own);
}

/**
 * Says prayers with the recorded voices. What was not recorded, or cannot be
 * loaded now, is said by the voice of the phone, and the prayer goes on.
 */
export class ClipPlayer extends SpeechPlayer {
    private isRecorded = true;
    /** Changes with every phrase and every stop, so that nothing from before goes on. */
    private run = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private unheard = 0;

    /** Whether to use the recordings at all. */
    setRecorded(isRecorded: boolean): void {
        this.isRecorded = isRecorded;
    }

    /** Reads which recordings there are, so that the first tap on Play does not have to wait for it. */
    prepare(language: Language): void {
        if (this.isRecorded) void loadRecordings(language);
    }

    override say(phrase: Phrase, options: PhraseOptions, events: PlayerEvents): void {
        const run = this.startOver();
        if (!this.isEnabled) return;
        if (!this.isRecorded) {
            super.say(phrase, options, events);
            return;
        }
        if (isListKnown(options.language)) {
            this.sayRecorded(phrase, options, events);
            return;
        }
        this.takeAudio(events.onLost).token.wakeClips();
        void loadRecordings(options.language).then(() => { if (run === this.run) this.sayRecorded(phrase, options, events); });
    }

    /** The silence is played like a recording: a locked phone would let a timer wait much longer, or for ever. */
    override rest(seconds: number, options: Pick<PhraseOptions, 'language' | 'upcoming'>, events: Pick<PlayerEvents, 'onEnd' | 'onLost'>): void {
        const run = this.startOver();
        if (!this.isRecorded) {
            super.rest(seconds, options, events);
            return;
        }
        const { token } = this.takeAudio(events.onLost);
        token.playSilence(seconds, () => { if (run === this.run) events.onEnd(); });
        const next = (options.upcoming?.() ?? []).flatMap((phrase) => clipsOf(phrase).flatMap(({ text }) => recordingOf(options.language, phrase.voice, text) ?? []));
        void getReady(next.slice(0, AHEAD)).then((address) => { if (address && run === this.run) token.prepareClip(address); });
    }

    override stop(): void {
        this.startOver();
        super.stop();
    }

    private startOver(): number {
        clearTimeout(this.timer);
        return ++this.run;
    }

    private sayRecorded(phrase: Phrase, options: PhraseOptions, events: PlayerEvents): void {
        const { language } = options;
        const recorded = (next: Phrase) => clipsOf(next).map((clip) => ({ ...clip, recording: recordingOf(language, next.voice, clip.text) }));
        const later = () => (options.upcoming?.() ?? []).flatMap(recorded).flatMap(({ recording }) => recording ?? []);
        const clips = recorded(phrase);
        // A locked phone does not speak itself, but the recordings after this go on
        if (phrase.isPrivate && document.hidden) {
            events.onEnd();
            return;
        }
        if (clips.some(({ recording }) => !recording)) {
            // A text of the day, or words that were not recorded: one voice says all of it
            void getReady(later().slice(0, AHEAD));
            super.say(phrase, options, events);
            return;
        }

        const { token } = this.takeAudio(events.onLost);
        token.wakeClips();
        const speed = Math.min(2, Math.max(0.5, options.rate / RECORDED_AT));
        const following = later();
        const sayClip = (index: number) => {
            const isLast = index === clips.length - 1;
            const { text, startsAt, recording } = clips[index];
            const goOn = () => this.wait((isLast ? pauseAfter(phrase) : PAUSE.sentence) / speed, () => (isLast ? events.onEnd() : sayClip(index + 1)));
            const next = [...clips.slice(index + 1).flatMap(({ recording: one }) => one ?? []), ...following].slice(0, AHEAD);
            this.playClip(token, recording!, speed, next, {
                onStart: () => events.onPart?.({ from: startsAt, to: startsAt + text.length }),
                onEnd: goOn,
                onFailed: () => this.sayWithPhone(token, { ...phrase, say: text }, options, { ...events, onEnd: goOn }),
            });
        };
        sayClip(0);
    }

    private playClip(token: AudioToken, recording: Recording, speed: number, next: Recording[], { onStart, onEnd, onFailed }: { onStart: () => void; onEnd: () => void; onFailed: () => void }): void {
        const { run } = this;
        soundOf(recording).then((address) => {
            if (run !== this.run) return;
            token.playClip({ address, seconds: recording.seconds, speed }, {
                onEnd: () => {
                    this.unheard = 0;
                    if (run === this.run) onEnd();
                },
                onFailed: () => {
                    void forgetSound(recording);
                    if (run === this.run) onFailed();
                },
            });
            onStart();
            void getReady(next).then((nextAddress) => { if (nextAddress && run === this.run) token.prepareClip(nextAddress); });
        }, (error) => {
            console.warn('A recording is missing, the voice of the device says this part:', error);
            if (run === this.run) onFailed();
        });
    }

    /** One part of a recorded prayer, in another voice. */
    private sayWithPhone(token: AudioToken, { say = '', voice, rate }: Phrase, { language, rate: ownRate }: PhraseOptions, { onEnd, onLost, onPart }: PlayerEvents): void {
        // A locked phone may say that it spoke when nothing was heard. A prayer that nobody hears must not go on.
        this.unheard = document.hidden ? this.unheard + 1 : 0;
        if (this.unheard >= MAX_UNHEARD) {
            this.unheard = 0;
            onLost();
            return;
        }
        const { run } = this;
        onPart?.(null);
        this.speak(token, language, { text: say, gender: voice, rate: rate ?? ownRate }, () => { if (run === this.run) onEnd(); }, false);
    }

    private wait(milliseconds: number, then: () => void): void {
        const { run } = this;
        this.timer = setTimeout(() => { if (run === this.run) then(); }, milliseconds);
    }
}
