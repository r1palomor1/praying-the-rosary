/** Puts a voice on the device, together with what it needs to speak. */
import { createOfflineFiles } from '../services/offlineFiles';
import { addressOf, filesOf, loadVoiceList, VOICE_CACHE, type VoiceId } from './voiceList';

const VOICES: readonly VoiceId[] = ['kristin', 'john', 'claude', 'davefx'];

export const offlineVoices = createOfflineFiles(VOICE_CACHE, VOICES, async (voice) => {
    try {
        const files = filesOf(await loadVoiceList(), voice);
        return { urls: files.map(({ file }) => addressOf(file)), bytes: files.reduce((sum, { bytes }) => sum + bytes, 0), sizes: files.map(({ bytes }) => bytes) };
    } catch (error) {
        console.warn('The list of the voices could not be read:', error);
        return null;
    }
});
