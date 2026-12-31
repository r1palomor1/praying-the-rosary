/**
 * The voices of the app for what is read aloud outside the Rosary. Use it through
 * src/audio/audioOwner.ts, so that only one part of the app speaks at a time.
 *
 * Each sentence is made on the device while the one before it is heard, and played like a
 * recording. So it also goes on when the phone is locked.
 */
import { clipDeck, silenceOf } from '../audio/clipDeck';
import type { ReadingVoices } from '../types';
import { speechChunks } from '../utils/speechChunks';
import { sanitizeTextForSpeech } from '../utils/textSanitizer';
import { ttsManager, type SpokenSegment } from '../utils/ttsManager';
import { readable } from './readable';
import { VOICE_OF, type VoiceId } from './voiceList';
import { isOnDevice, voiceMaker, type Speech } from './voiceMaker';

/** The speed in the settings at which it speaks as it was made. The recorded prayers have the same. */
const MADE_AT = 0.85;
/** In seconds, after every part. */
const BREATH = 0.3;
/** The first part is short, so that something is heard soon. */
const FIRST_PART = 90;
/** So many letters are made before they are needed. That is about a minute. */
const AHEAD = 900;
/** After so many failures in a row the voice of the phone reads, until the app starts again. */
const MAX_FAILURES = 2;

interface Part {
    /** Empty when there is only a silence. */
    text: string;
    silence: number;
    speed: number;
    segment: SpokenSegment;
    /** Where the text and its segment start and end. */
    isFirst: boolean;
    isLast: boolean;
}

export interface ReadingEvents {
    onEnd: () => void;
    /** The phone stopped it: a call, or another app. */
    onInterrupted: () => void;
    /** What has not been said yet, for another voice. */
    onFailed: (rest: SpokenSegment[]) => void;
}

function partsOf(segments: SpokenSegment[], language: 'en' | 'es', ownRate: number): Part[] {
    let hasBegun = false;
    return segments.flatMap((segment): Part[] => {
        const text = readable(sanitizeTextForSpeech(segment.text), language);
        const texts = /\p{L}/u.test(text) ? speechChunks(text, hasBegun ? undefined : FIRST_PART) : [''];
        hasBegun ||= texts[0] !== '';
        const speed = Math.min(2, Math.max(0.5, (segment.rate || ownRate) / MADE_AT));
        return texts.map((part, index) => {
            const isLast = index === texts.length - 1;
            const silence = isLast ? (segment.postPause ?? 0) / 1000 : BREATH;
            return { text: part, silence: part ? Math.max(BREATH, silence) : silence, speed, segment, isFirst: index === 0, isLast };
        });
    });
}

class ReadingVoice {
    private voices: ReadingVoices = {};
    private failures = 0;
    private made = new Map<number, Promise<Speech>>();
    /** Changes with every text and every stop, so that nothing from before goes on. */
    private run = 0;

    /** What someone chose in the settings. */
    setVoices(voices: ReadingVoices): void {
        this.voices = voices;
        this.failures = 0;
    }

    private get voice(): VoiceId | null {
        const { language } = ttsManager.spoken;
        const chosen = this.voices[language];
        return chosen && chosen !== 'phone' && this.failures < MAX_FAILURES ? VOICE_OF[language][chosen] : null;
    }

    /** Whether it reads now. If it is not on the device, it will say so. */
    get isChosen(): boolean {
        return this.voice !== null;
    }

    /** Starts the voice, which takes some seconds, before it is needed. */
    prepare(): void {
        const { voice } = this;
        if (!voice) return;
        void isOnDevice(voice).then((isHere) => {
            if (isHere) return voiceMaker.make({ voice, text: '', silence: 0 }, () => voice === this.voice).then(({ address }) => URL.revokeObjectURL(address));
        }).catch((error) => console.warn('A voice could not be started:', error));
    }

    speak(segments: SpokenSegment[], { onEnd, onInterrupted, onFailed }: ReadingEvents): void {
        this.forget();
        const { run, made } = this;
        const isNow = () => run === this.run;
        const voice = this.voice!;
        // In the tap itself, see there. The other one is for the voice of the phone, if this one fails
        clipDeck.wake();
        ttsManager.prepareInTap();

        const { language, rate } = ttsManager.spoken;
        const parts = partsOf(segments, language, rate);
        const makeUntil = (from: number) => {
            for (let index = from, letters = 0; index < parts.length && letters < AHEAD; letters += parts[index++].text.length) {
                const { text, silence } = parts[index];
                if (!text || made.has(index)) continue;
                const speech = voiceMaker.make({ voice, text, silence }, isNow);
                // Whether it failed is only asked when its turn comes
                speech.catch(() => {});
                made.set(index, speech);
            }
        };

        const fail = (index: number, hasStarted: boolean, error: unknown) => {
            if (!isNow()) return;
            console.warn('The voice of the app failed, the voice of the device goes on:', error);
            this.stop();
            const { segment } = parts[index];
            const later = parts.slice(index).filter((part) => part.segment === segment).map(({ text }) => text).join(' ');
            const isBegun = hasStarted || !parts[index].isFirst;
            onFailed([{ ...segment, text: later, ...(isBegun && { onStart: undefined }) }, ...segments.slice(segments.indexOf(segment) + 1)]);
        };

        const goOn = (index: number): void => {
            if (!isNow()) return;
            if (index === parts.length) {
                onEnd();
                // Nothing else followed at once
                if (isNow()) this.stop();
                return;
            }
            const { text, silence, speed, segment, isFirst, isLast } = parts[index];
            const begin = () => { if (isFirst) segment.onStart?.(); };
            const finish = () => {
                if (isLast) segment.onEnd?.();
                goOn(index + 1);
            };
            makeUntil(index);
            if (!text) {
                begin();
                if (!isNow()) return;
                if (silence) clipDeck.play({ address: silenceOf(silence), seconds: silence, speed: 1, patience: 3 }, { onEnd: finish, onFailed: finish, onInterrupted });
                else finish();
                return;
            }
            made.get(index)!.then(({ address, seconds }) => {
                if (!isNow()) return;
                clipDeck.play({ address, seconds, speed }, {
                    onEnd: () => {
                        URL.revokeObjectURL(address);
                        this.failures = 0;
                        ttsManager.forgetFailures();
                        finish();
                    },
                    onFailed: () => {
                        this.failures++;
                        fail(index, true, 'The sound cannot be played');
                    },
                    onInterrupted,
                });
                begin();
                void made.get(index + 1)?.then((next) => { if (isNow()) clipDeck.prepare(next.address); }, () => {});
            }, (error) => {
                if (isNow()) this.failures++;
                fail(index, false, error);
            });
        };

        void isOnDevice(voice).then((isHere) => (isHere ? goOn(0) : fail(0, false, 'It is not on this device')));
    }

    stop(): void {
        this.forget();
        clipDeck.stop();
    }

    /** Nothing from before goes on, and the sounds that were made for it are thrown away. */
    private forget(): void {
        this.run++;
        this.made.forEach((speech) => void speech.then(({ address }) => URL.revokeObjectURL(address), () => {}));
        this.made = new Map();
    }
}

export const readingVoice = new ReadingVoice();
