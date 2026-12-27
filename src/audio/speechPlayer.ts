import type { AudioPlayer, Phrase, PhraseOptions, PlayerEvents } from '../engine/prayerSession';
import type { Language } from '../types';
import { ttsManager, type SpokenSegment } from '../utils/ttsManager';
import { requestAudio, type AudioOwner, type AudioToken } from './audioOwner';

/** Says prayers with the voices of the phone or the computer. */
export class SpeechPlayer implements AudioPlayer {
    protected isEnabled = true;
    private readonly owner: AudioOwner;
    private token: AudioToken | null = null;
    private resting: ReturnType<typeof setTimeout> | undefined;

    constructor(owner: AudioOwner) {
        this.owner = owner;
    }

    /** The audio may be switched off in the settings. Then nothing is said. */
    setEnabled(isEnabled: boolean): void {
        this.isEnabled = isEnabled;
    }

    say({ text, say, voice, rate, isPrivate }: Phrase, { language, rate: ownRate, continues }: PhraseOptions, { onEnd, onLost, onPart }: PlayerEvents): void {
        if (!this.isEnabled) return;
        const { token, wasOurs } = this.takeAudio(onLost);
        onPart?.(null);
        this.speak(token, language, { text: say ?? text, gender: voice, rate: rate ?? ownRate, isPrivate }, onEnd, continues && wasOurs);
    }

    /** The phone does not speak while it is locked, so here a timer is enough. */
    rest(seconds: number, _options: Pick<PhraseOptions, 'language' | 'upcoming'>, { onEnd }: Pick<PlayerEvents, 'onEnd' | 'onLost'>): void {
        clearTimeout(this.resting);
        this.resting = setTimeout(onEnd, seconds * 1000);
    }

    stop(): void {
        clearTimeout(this.resting);
        this.token?.stop();
        this.token = null;
    }

    protected speak(token: AudioToken, language: Language, segment: SpokenSegment, onEnd: () => void, continues: boolean): void {
        void ttsManager.setLanguage(language);
        token.speak([segment], onEnd, { continues });
    }

    /** Whoever else is speaking stops. */
    protected takeAudio(onLost: () => void): { token: AudioToken; wasOurs: boolean } {
        const wasOurs = this.token?.isValid ?? false;
        if (!this.token || !wasOurs) this.token = requestAudio(this.owner, { onLost });
        return { token: this.token, wasOurs };
    }
}
