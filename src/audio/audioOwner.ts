/**
 * Only one part of the app speaks at a time. Whoever wants to speak asks for the
 * audio here and gets a token. Without a valid token nothing is said, and nobody
 * can stop someone else's speech by mistake.
 *
 * The one who was speaking is told with `onLost`, so that it can show Play again.
 * It keeps its place, and does not go on by itself afterwards.
 */
import { ttsManager, type SpokenSegment } from '../utils/ttsManager';
import { readingVoice } from '../voices/readingVoice';
import { clipDeck, silenceOf, type Clip, type ClipEvents } from './clipDeck';

export type AudioOwner = 'rosary' | 'sacred' | 'sacred-quick-play' | 'bible' | 'readings' | 'ai-chat' | 'inspiration' | 'app';

/** They may have a voice of the app: src/voices/readingVoice.ts. The Rosary has its recordings. */
const READERS: readonly AudioOwner[] = ['bible', 'readings', 'ai-chat', 'inspiration'];

const hasVoiceOfApp = (owner: AudioOwner) => READERS.includes(owner) && readingVoice.isChosen;

interface AudioClaim {
    onLost: () => void;
}

export class AudioToken {
    readonly owner: AudioOwner;
    readonly onLost: () => void;
    /** The voice of the phone speaks, and not one of the app. */
    isByPhone: boolean;

    constructor(owner: AudioOwner, onLost: () => void) {
        this.owner = owner;
        this.onLost = onLost;
        this.isByPhone = !hasVoiceOfApp(owner);
    }

    get isValid(): boolean {
        return current === this;
    }

    /**
     * Says these texts one after the other. `continues`: they follow at once what this owner just said.
     * Returns false, and says nothing, when someone else has the audio.
     */
    speak(segments: SpokenSegment[], onEnd?: () => void, { continues = false } = {}): boolean {
        if (!this.isValid) return false;
        const end = () => { if (this.isValid) onEnd?.(); };
        const speakWithPhone = (texts: SpokenSegment[]) => {
            this.isByPhone = true;
            ttsManager.setOnEnd(end);
            void ttsManager.speakSegments(texts, { continues });
        };
        readingVoice.stop();
        if (!hasVoiceOfApp(this.owner)) {
            speakWithPhone(segments);
            return true;
        }
        this.isByPhone = false;
        ttsManager.stop();
        readingVoice.speak(segments, {
            onEnd: end,
            onInterrupted: () => { if (this.isValid) tell(this); },
            onFailed: (rest) => {
                if (!this.isValid) return;
                // A locked phone may say that it spoke when nothing was heard. Then nothing may count as read
                if (document.hidden) tell(this);
                else speakWithPhone(rest);
            },
        });
        return true;
    }

    /** Plays a recording. Like `speak`, only with a valid token. */
    playClip(clip: Clip, { onEnd, onFailed }: Omit<ClipEvents, 'onInterrupted'>): void {
        if (!this.isValid) return;
        clipDeck.play(clip, {
            onEnd: () => {
                // The prayer was heard, so what the voice of the phone missed before was not everything
                ttsManager.forgetFailures();
                if (this.isValid) onEnd();
            },
            onFailed: () => { if (this.isValid) onFailed(); },
            onInterrupted: () => { if (this.isValid) tell(this); },
        });
    }

    /** Nothing is heard for so many seconds. To the phone it is a recording like every other one. */
    playSilence(seconds: number, onEnd: () => void): void {
        if (!this.isValid) return;
        const goOn = () => { if (this.isValid) onEnd(); };
        clipDeck.play({ address: silenceOf(seconds), seconds, speed: 1, patience: 3 }, { onEnd: goOn, onFailed: goOn, onInterrupted: () => { if (this.isValid) tell(this); } });
    }

    /** Loads the recording that comes next. */
    prepareClip(address: string): void {
        if (this.isValid) clipDeck.prepare(address);
    }

    /** See `ClipDeck.wake`. */
    wakeClips(): void {
        if (this.isValid) clipDeck.wake();
    }

    /** Does nothing when someone else has the audio. */
    stop(): void {
        if (!this.isValid) return;
        current = null;
        stopSound();
    }
}

let current: AudioToken | null = null;

function stopSound(): void {
    ttsManager.stop();
    readingVoice.stop(); // and the recordings
}

/** Takes the audio. Whoever had it stops. The same owner may ask again, for example for its next text. */
export function requestAudio(owner: AudioOwner, { onLost }: AudioClaim): AudioToken {
    const previous = current;
    const token = new AudioToken(owner, onLost);
    current = token;
    if (previous && previous.owner !== owner) {
        stopSound();
        tell(previous);
    }
    return token;
}

/** Stops the speech of this owner, and of nobody else. */
export function stopAudioOf(owner: AudioOwner): void {
    if (current?.owner === owner) current.stop();
}

/** Stops whoever is speaking. For when stored data is about to change, or the app has failed. */
export function silenceEveryone(): void {
    const previous = current;
    current = null;
    stopSound();
    if (previous) tell(previous);
}

// Without a voice nothing is prayed or read, so nothing may be recorded as finished either
ttsManager.setOnVoiceFailed(silenceEveryone);

/** For a part of the app that speaks now and then, and has one way to show that it stopped. */
export function speakerFor(owner: AudioOwner, onLost: () => void) {
    return {
        speak: (segments: SpokenSegment[], onEnd?: () => void) => requestAudio(owner, { onLost }).speak(segments, onEnd),
        stop: () => stopAudioOf(owner),
    };
}

/** For a screen that will read something aloud: the voice of the app takes some seconds to start. */
export const prepareReadingVoice = () => readingVoice.prepare();

/** See `ttsManager.prepareInTap`. */
export const prepareAudioInTap = () => ttsManager.prepareInTap();

function tell(owner: AudioToken): void {
    try {
        owner.onLost();
    } catch (error) {
        console.error('A player could not be paused:', error);
    }
}
