import type { AudioPlayer, Phrase, PhraseOptions } from '../engine/prayerSession';
import { ttsManager } from '../utils/ttsManager';
import { requestAudio, type AudioOwner, type AudioToken } from './audioOwner';

/** Says prayers with the voices of the phone or the computer. */
export class SpeechPlayer implements AudioPlayer {
    private readonly owner: AudioOwner;
    private token: AudioToken | null = null;

    private isEnabled = true;

    constructor(owner: AudioOwner) {
        this.owner = owner;
    }

    /** The audio may be switched off in the settings. Then nothing is said. */
    setEnabled(isEnabled: boolean): void {
        this.isEnabled = isEnabled;
    }

    say({ text, voice }: Phrase, { language, rate, continues }: PhraseOptions, { onEnd, onLost }: { onEnd: () => void; onLost: () => void }): void {
        if (!this.isEnabled) return;
        const isOurs = this.token?.isValid ?? false;
        if (!isOurs || !this.token) this.token = requestAudio(this.owner, { onLost });
        void ttsManager.setLanguage(language);
        this.token.speak([{ text, gender: voice, rate }], onEnd, { continues: continues && isOurs });
    }

    stop(): void {
        this.token?.stop();
        this.token = null;
    }
}
