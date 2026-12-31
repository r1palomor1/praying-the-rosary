import type { Language, VoiceNames } from '../types';
import { pickVoice, voicesFor, type SpeakerRole } from './phoneVoices';
import { speechChunks } from './speechChunks';
import { sanitizeTextForSpeech } from './textSanitizer';

/** Use it through src/audio/audioOwner.ts, so that only one part of the app speaks at a time. */
export interface SpokenSegment {
    text: string;
    gender: 'female' | 'male';
    rate?: number;
    /** Someone's own words: never written to the log, and only for a voice that does not need the internet. */
    isPrivate?: boolean;
    postPause?: number;
    onStart?: () => void;
    onEnd?: () => void;
}

const MAX_FAILURES = 3;
const VOICES_COME_WITHIN = 2_000;
/** Of an ordinary voice at its own speed. */
const WORDS_PER_SECOND = 3;

/** Long texts are spoken in parts. What belongs to a text happens at its first and its last part. */
function utterancesOf(segments: SpokenSegment[]): SpokenSegment[] {
    return segments.flatMap(({ text, gender, rate, isPrivate, onStart, onEnd, postPause }) => {
        const chunks = speechChunks(sanitizeTextForSpeech(text));
        return chunks.map((chunk, index): SpokenSegment => ({
            text: chunk,
            gender,
            rate,
            isPrivate,
            ...(index === 0 && { onStart }),
            ...(index === chunks.length - 1 && { onEnd, postPause }),
        }));
    });
}

class UnifiedTTSManager {
    private language: Language = 'en';
    private volume: number = 0.8;
    private speechRate: number = 0.85;
    private voiceNames: VoiceNames = {};
    private readonly startedAt = Date.now();
    private watchdog: ReturnType<typeof setTimeout> | undefined;
    private onEndCallback?: () => void;
    private playbackId: number = 0;
    private activeUtterance: SpeechSynthesisUtterance | null = null;
    private failuresInARow: number = 0;
    private onVoiceFailed?: () => void;

    // Getter to satisfy linter and potentially for debugging
    get activeUtteranceRef() {
        return this.activeUtterance;
    }

    /** Some places where the app can run have no voice at all. */
    private get synth(): SpeechSynthesis | undefined {
        return window.speechSynthesis;
    }

    /** What the app speaks now. The voices of the app follow it too: src/voices/readingVoice.ts. */
    get spoken(): { language: Language; rate: number } {
        return { language: this.language, rate: this.speechRate };
    }

    get available(): boolean {
        return this.synth !== undefined;
    }

    /**
     * Use these voices where the device has them
     */
    setVoiceNames(voiceNames: VoiceNames) {
        this.voiceNames = voiceNames;
    }

    /** The voices of this device for one language, the best one first. */
    listVoices(language: Language, role: SpeakerRole): SpeechSynthesisVoice[] {
        return voicesFor(this.synth?.getVoices() ?? [], language, role);
    }

    /** The voice that speaks when nobody has chosen one for this role. */
    automaticVoice(language: Language, role: SpeakerRole): SpeechSynthesisVoice | null {
        return pickVoice(this.synth?.getVoices() ?? [], language, role, { [language]: { ...this.voiceNames[language], [role]: undefined } });
    }

    /** Something else was heard in the meantime, so what failed before is not "in a row" any more. */
    forgetFailures() {
        this.failuresInARow = 0;
    }

    /**
     * Set language
     */
    async setLanguage(language: Language) {
        this.language = language;
    }

    /**
     * Set volume
     */
    setVolume(volume: number) {
        this.volume = Math.max(0, Math.min(1, volume));
    }

    /**
     * Set speech rate
     */
    setSpeechRate(rate: number) {
        this.speechRate = Math.max(0.5, Math.min(2.0, rate));
    }

    /**
     * Called when the voice fails several times in a row. Going on would pass over the texts in silence.
     */
    setOnVoiceFailed(callback: () => void) {
        this.onVoiceFailed = callback;
    }

    /**
     * Set end callback
     */
    setOnEnd(callback: () => void) {
        this.onEndCallback = callback;
    }

    /**
     * Get current engine (always Web Speech API now)
     */
    getCurrentEngine(): 'webspeech' {
        return 'webspeech';
    }

    /**
     * Some phones only let an app speak from a tap. Call this in the tap when the
     * text has to be loaded first, so that it may still be spoken afterwards.
     */
    prepareInTap() {
        if (this.synth && !this.synth.speaking) this.synth.speak(new SpeechSynthesisUtterance(''));
    }

    /**
     * Speak segments using Web Speech API
     */
    async speakSegments(segments: SpokenSegment[], { continues = false } = {}): Promise<void> {
        // Stop previous playback and increment ID to invalidate any pending async operations.
        // Nothing is left to stop when this follows a text that has just ended.
        if (continues) this.playbackId++;
        else this.stop();
        const currentId = this.playbackId;

        const { synth } = this;
        if (!synth) {
            // There is no voice at all, so there is nothing to pass over either
            setTimeout(() => { if (this.playbackId === currentId) this.onVoiceFailed?.(); });
            return;
        }
        // Without a wait where possible: some phones only speak in the tap itself
        if (!this.hasVoices(synth)) await this.waitForVoices(synth);
        if (this.playbackId === currentId) this.speakWithWebSpeech(synth, utterancesOf(segments), currentId, continues);
    }

    /** Some browsers only know their voices a moment after the app has started. */
    private hasVoices(synth: SpeechSynthesis): boolean {
        return synth.getVoices().length > 0 || Date.now() - this.startedAt >= VOICES_COME_WITHIN;
    }

    private waitForVoices(synth: SpeechSynthesis): Promise<void> {
        return new Promise((resolve) => {
            const done = () => {
                clearTimeout(timer);
                synth.removeEventListener?.('voiceschanged', done);
                resolve();
            };
            const timer = setTimeout(done, VOICES_COME_WITHIN - (Date.now() - this.startedAt));
            synth.addEventListener?.('voiceschanged', done);
        });
    }

    /**
     * Speak using Web Speech API
     */
    private speakWithWebSpeech(synth: SpeechSynthesis, parts: SpokenSegment[], playbackId: number, continues: boolean) {
        let currentIndex = 0;

        const speakNext = () => {
            // Check cancellation
            if (this.playbackId !== playbackId) return;

            if (currentIndex >= parts.length) {
                if (this.onEndCallback) {
                    this.onEndCallback();
                }
                return;
            }

            const segment = parts[currentIndex];
            let { text } = segment;

            // Hardware Wake-up Buffer Note: We previously used ", , " here to wake up Bluetooth 
            // devices, but that caused audible clicks/glitches on initial startup with some voices. 
            // We now pass the clean string and rely on the OS to handle the audio buffer gracefully.
            if (currentIndex === 0 && !continues) {
                text = "\u200B " + text; // Zero-width space instead of commas
            }

            // Some voices send what they say to the internet
            const voices = segment.isPrivate ? synth.getVoices().filter(({ localService }) => localService !== false) : synth.getVoices();
            const voice = pickVoice(voices, this.language, segment.gender === 'female' ? 'leader' : 'response', this.voiceNames);
            if (segment.isPrivate && !voice) {
                segment.onEnd?.();
                currentIndex++;
                speakNext();
                return;
            }

            const utterance = new SpeechSynthesisUtterance(text);
            this.activeUtterance = utterance; // Prevent GC
            if (voice) utterance.voice = voice;
            utterance.lang = voice?.lang.replace('_', '-') ?? (this.language === 'en' ? 'en-US' : 'es-ES');
            utterance.volume = this.volume;
            utterance.rate = segment.rate || this.speechRate;
            utterance.pitch = 1.0;

            /** Whatever happens to this part, only the first thing counts. */
            const finish = (then: () => void) => {
                if (this.playbackId !== playbackId || this.activeUtterance !== utterance) return;
                clearTimeout(this.watchdog);
                this.activeUtterance = null;
                then();
            };

            // One text that fails is passed over
            const fail = () => finish(() => {
                // The Rosary does not stop for an intention that could not be read
                if (!segment.isPrivate) this.failuresInARow++;
                if (this.failuresInARow >= MAX_FAILURES) {
                    this.failuresInARow = 0;
                    this.stop();
                    this.onVoiceFailed?.();
                    return;
                }
                currentIndex++;
                speakNext();
            });

            utterance.onstart = () => {
                // Call segment-specific onStart callback if provided
                if (this.playbackId === playbackId && segment.onStart) {
                    segment.onStart();
                }
            };

            utterance.onend = () => {
                this.failuresInARow = 0;
                finish(() => {
                    segment.onEnd?.();
                    const nextStep = () => {
                        currentIndex++;
                        speakNext();
                    };

                    // Handle programmable pause after this segment
                    if (segment.postPause && segment.postPause > 0) {
                        setTimeout(nextStep, segment.postPause);
                    } else {
                        nextStep();
                    }
                });
            };

            utterance.onerror = (event) => {
                // Ignore interruption errors (caused by stop/cancel)
                if (event.error === 'interrupted' || event.error === 'canceled') {
                    return;
                }
                console.error('Speech synthesis error:', segment.isPrivate ? event.error : event);
                fail();
            };

            // A voice that never answers has failed too
            const words = text.trim().split(/\s+/).length;
            this.watchdog = setTimeout(() => {
                if (this.playbackId !== playbackId || this.activeUtterance !== utterance) return;
                console.error('The voice did not finish this text:', segment.isPrivate ? '(an intention)' : text);
                synth.cancel();
                fail();
            }, ((words / (WORDS_PER_SECOND * utterance.rate)) * 3 + 5) * 1000);

            synth.speak(utterance);
        };

        speakNext();
    }

    /**
     * Stop all audio
     */
    stop() {
        // Increment playback ID to invalidate any pending operations
        this.playbackId++;
        clearTimeout(this.watchdog);
        this.synth?.cancel();
        this.activeUtterance = null;
    }
}

// Export singleton instance
export const ttsManager = new UnifiedTTSManager();
