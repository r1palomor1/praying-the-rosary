/** "Listen" in the settings: some words in a voice of the app, before it is downloaded. */
import { fetchKept } from '../services/keptFiles';
import { loadVoiceList, sampleOf, VOICE_CACHE, type VoiceId } from '../voices/voiceList';
import { requestAudio } from './audioOwner';

/** The speed in the settings at which a voice is heard as it was made. */
const MADE_AT = 0.85;

/** `rate`: the speed in the settings. Call it in the tap itself. Returns how to stop it. */
export function playSample(id: VoiceId, rate: number, onFailed: () => void): () => void {
    const token = requestAudio('app', { onLost: () => {} });
    token.wakeClips();
    const fail = () => {
        if (!token.isValid) return;
        token.stop();
        onFailed();
    };
    Promise.all([loadVoiceList(), fetchKept(VOICE_CACHE, sampleOf(id)).then((response) => response.blob())]).then(([{ voices }, sound]) => {
        const address = URL.createObjectURL(sound);
        const over = (then: () => void) => () => {
            URL.revokeObjectURL(address);
            then();
        };
        token.playClip({ address, seconds: voices[id].sample, speed: Math.min(2, Math.max(0.5, rate / MADE_AT)) }, { onEnd: over(() => token.stop()), onFailed: over(fail) });
    }).catch(fail);
    return () => token.stop();
}
