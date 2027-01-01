import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { Language } from '../types';
import { useScreenOn } from '../utils/wakeLock';
import { connectLockScreen, showOnLockScreen } from './mediaSession';

/** A voice that reads and goes on when its screen was left. The functions never change. */
export interface VoiceControls {
    getState: () => { isByPhone: boolean; language: Language | null };
    pause: () => void;
    goOn: () => void;
    skip: (by: 1 | -1) => void;
    stop: () => void;
}

interface VoiceNow {
    status: 'idle' | 'playing' | 'paused';
    isByPhone: boolean;
    /** What the lock screen shows. */
    title: string;
    artist: string;
    album: string;
    /** Someone else speaks or prays now. */
    isOtherPlaying: boolean;
}

/**
 * What belongs to such a voice on every screen: the screen stays on, a phone that is locked, and the buttons on the lock
 * screen. Returns whether it has the lock screen. There is only one, and whoever spoke last has it.
 */
export function useVoiceInApp(controls: VoiceControls, { status, isByPhone, title, artist, album, isOtherPlaying }: VoiceNow): boolean {
    const { language } = useApp();
    const isPlaying = status === 'playing';
    useScreenOn(isPlaying);

    // The words that are being read are in the other language
    useEffect(() => {
        const { language: read } = controls.getState();
        if (read && read !== language) controls.stop();
    }, [controls, language]);

    // A voice of the app goes on in the pocket. The one of the phone does not, or says that it spoke when nothing was heard.
    useEffect(() => {
        const onHidden = () => { if (document.hidden && controls.getState().isByPhone) controls.pause(); };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, [controls]);

    const [wasLast, setWasLast] = useState(false);
    if (isPlaying && !wasLast) setWasLast(true);
    if (isOtherPlaying && !isPlaying && wasLast) setWasLast(false);
    const hasLockScreen = wasLast && status !== 'idle' && !isByPhone;

    useEffect(() => {
        if (!hasLockScreen) return;
        return connectLockScreen({ play: controls.goOn, pause: controls.pause, previoustrack: () => controls.skip(-1), nexttrack: () => controls.skip(1) });
    }, [hasLockScreen, controls]);
    useEffect(() => {
        if (hasLockScreen) showOnLockScreen({ title, artist, album, isPlaying });
    }, [hasLockScreen, title, artist, album, isPlaying]);

    return hasLockScreen;
}
