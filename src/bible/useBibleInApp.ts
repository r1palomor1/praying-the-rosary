import { useEffect, useState, useSyncExternalStore } from 'react';
import { connectLockScreen, showOnLockScreen } from '../audio/mediaSession';
import { useApp } from '../context/AppContext';
import { useSessionState } from '../context/prayerSessionContext';
import { useScreenOn } from '../utils/wakeLock';
import { getBiblePlayer, killBiblePlayback, pauseBible, resumeBible, skipChapter, subscribeToBible } from './biblePlayer';
import { BIBLE_WORDS } from './bibleScript';

const ALBUM = { en: 'Bible in a Year', es: 'Biblia en un Año' };

/** Only what is needed here, so that the app is not drawn again with every phrase. */
const useBible = <T extends string | number | boolean | null>(what: (state: ReturnType<typeof getBiblePlayer>) => T): T =>
    useSyncExternalStore(subscribeToBible, () => what(getBiblePlayer()));

/**
 * What belongs to the voice of the Bible on every screen: the screen stays on, a phone that is locked, and the buttons
 * on the lock screen. Returns whether the Bible has the lock screen. The Rosary has it otherwise: there is only one.
 */
export function useBibleInApp(): boolean {
    const { language } = useApp();
    const status = useBible((state) => state.status);
    const isByPhone = useBible((state) => state.isByPhone);
    const chapter = useBible((state) => state.chapter);
    const day = useBible((state) => state.day);
    const isPlaying = status === 'playing';
    useScreenOn(isPlaying);

    // The words that are being read are in the other language
    useEffect(() => {
        const { language: read } = getBiblePlayer();
        if (read && read !== language) killBiblePlayback();
    }, [language]);

    // A voice of the app goes on in the pocket. The one of the phone does not, or says that it spoke when nothing was heard.
    useEffect(() => {
        const onHidden = () => { if (document.hidden && getBiblePlayer().isByPhone) pauseBible(); };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, []);

    // Whoever spoke last
    const isPraying = useSessionState().status === 'playing';
    const [wasLast, setWasLast] = useState(false);
    if (isPlaying && !wasLast) setWasLast(true);
    if (isPraying && !isPlaying && wasLast) setWasLast(false);
    const hasLockScreen = wasLast && status !== 'idle' && !isByPhone;

    useEffect(() => {
        if (!hasLockScreen) return;
        return connectLockScreen({ play: resumeBible, pause: pauseBible, previoustrack: () => skipChapter(-1), nexttrack: () => skipChapter(1) });
    }, [hasLockScreen]);
    useEffect(() => {
        if (!hasLockScreen) return;
        const { language: read } = getBiblePlayer();
        const title = `${BIBLE_WORDS[read ?? language].day} ${day}`;
        showOnLockScreen({ title: chapter ?? title, artist: title, album: ALBUM[read ?? language], isPlaying });
    }, [hasLockScreen, chapter, day, isPlaying, language]);

    return hasLockScreen;
}
