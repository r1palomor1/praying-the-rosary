import { useSyncExternalStore } from 'react';
import { BIBLE_WORDS } from '../bible/bibleScript';
import { getBiblePlayer, killBiblePlayback, pauseBible, resumeBible, skipChapter, subscribeToBible, type BiblePlayerState } from '../bible/biblePlayer';
import { useSessionState } from '../context/prayerSessionContext';
import { getReadingsPlayer, killDailyReadingsPlayback, pauseReadings, resumeReadings, skipReading, subscribeToReadings, type ReadingsPlayerState } from '../readings/readingsPlayer';
import { parseLocalDate } from '../utils/dates';
import { formatCitation } from '../utils/textSanitizer';
import { useVoiceInApp, type VoiceControls } from './useVoiceInApp';

const ALBUMS = { bible: { en: 'Bible in a Year', es: 'Biblia en un Año' }, readings: { en: 'Daily Readings', es: 'Lecturas Diarias' } };

const BIBLE: VoiceControls = { getState: getBiblePlayer, pause: pauseBible, goOn: resumeBible, skip: skipChapter, stop: killBiblePlayback };
const READINGS: VoiceControls = { getState: getReadingsPlayer, pause: pauseReadings, goOn: resumeReadings, skip: skipReading, stop: killDailyReadingsPlayback };

type Simple = string | number | boolean | null;
/** Only what is needed here, so that the app is not drawn again with every phrase. */
const useBible = <T extends Simple>(what: (state: BiblePlayerState) => T): T => useSyncExternalStore(subscribeToBible, () => what(getBiblePlayer()));
const useReadings = <T extends Simple>(what: (state: ReadingsPlayerState) => T): T => useSyncExternalStore(subscribeToReadings, () => what(getReadingsPlayer()));

const dayName = ({ date, language }: ReadingsPlayerState) =>
    (date ? parseLocalDate(date).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : '');
const partName = ({ part, language }: ReadingsPlayerState) =>
    (part ? [part.title, part.citation && formatCitation(part.citation, language ?? 'en')].filter(Boolean).join(': ') : null);

/** The voices of Bible in a Year and Daily Readings, on every screen. Returns whether one of them has the lock screen. The Rosary has it otherwise. */
export function useReadersInApp(): boolean {
    const isPraying = useSessionState().status === 'playing';

    const bible = useBible(({ status }) => status);
    const bibleLanguage = useBible(({ language }) => language ?? 'en');
    const day = `${BIBLE_WORDS[bibleLanguage].day} ${useBible((state) => state.day)}`;
    const readings = useReadings(({ status }) => status);
    const readingsLanguage = useReadings(({ language }) => language ?? 'en');
    const date = useReadings(dayName);

    const hasBible = useVoiceInApp(BIBLE, {
        status: bible, isByPhone: useBible(({ isByPhone }) => isByPhone), title: useBible(({ chapter }) => chapter) ?? day, artist: day, album: ALBUMS.bible[bibleLanguage],
        isOtherPlaying: isPraying || readings === 'playing',
    });
    const hasReadings = useVoiceInApp(READINGS, {
        status: readings, isByPhone: useReadings(({ isByPhone }) => isByPhone), title: useReadings(partName) ?? date, artist: date, album: ALBUMS.readings[readingsLanguage],
        isOtherPlaying: isPraying || bible === 'playing',
    });
    return hasBible || hasReadings;
}
