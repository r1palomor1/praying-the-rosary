/**
 * Only one part of the app speaks at a time. Whoever wants to speak asks for the
 * audio here and gets a token. Without a valid token nothing is said, and nobody
 * can stop someone else's speech by mistake.
 *
 * The one who was speaking is told with `onLost`, so that it can show Play again.
 * It keeps its place, and does not go on by itself afterwards.
 */
import { ttsManager, type SpokenSegment } from '../utils/ttsManager';

export type AudioOwner = 'rosary' | 'sacred' | 'sacred-quick-play' | 'bible' | 'readings' | 'ai-chat' | 'inspiration' | 'app';

interface AudioClaim {
    onLost: () => void;
}

export class AudioToken {
    readonly owner: AudioOwner;
    readonly onLost: () => void;

    constructor(owner: AudioOwner, onLost: () => void) {
        this.owner = owner;
        this.onLost = onLost;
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
        ttsManager.setOnEnd(() => { if (this.isValid) onEnd?.(); });
        void ttsManager.speakSegments(segments, { continues });
        return true;
    }

    /** Does nothing when someone else has the audio. */
    stop(): void {
        if (!this.isValid) return;
        current = null;
        ttsManager.stop();
    }
}

let current: AudioToken | null = null;

/** Takes the audio. Whoever had it stops. The same owner may ask again, for example for its next text. */
export function requestAudio(owner: AudioOwner, { onLost }: AudioClaim): AudioToken {
    const previous = current;
    const token = new AudioToken(owner, onLost);
    current = token;
    if (previous && previous.owner !== owner) {
        ttsManager.stop();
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
    ttsManager.stop();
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

/** See `ttsManager.prepareInTap`. */
export const prepareAudioInTap = () => ttsManager.prepareInTap();

function tell(owner: AudioToken): void {
    try {
        owner.onLost();
    } catch (error) {
        console.error('A player could not be paused:', error);
    }
}
