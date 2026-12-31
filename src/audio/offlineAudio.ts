/** "Download prayers for offline": all recordings of one language. */
import { createOfflineFiles } from '../services/offlineFiles';
import { AUDIO_CACHE, loadRecordings } from './recordings';

export const offlineAudio = createOfflineFiles(AUDIO_CACHE, ['en', 'es'], async (language) => {
    const list = await loadRecordings(language);
    return list && { urls: [...list.clips.values()].map(({ url }) => url), bytes: list.bytes };
});
