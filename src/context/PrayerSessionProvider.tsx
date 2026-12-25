import { useEffect, useState, type ReactNode } from 'react';
import { SpeechPlayer } from '../audio/speechPlayer';
import { subscribeToData } from '../data-safety/dataEvents';
import { PrayerSession } from '../engine/prayerSession';
import { openRosaryScript } from '../engine/rosaryScript';
import { useInUse } from '../pwa/inUse';
import { recordRosaryCompletion } from '../services/completions';
import { todaysStep, savePrayerProgress } from '../utils/storage';
import { wakeLockManager } from '../utils/wakeLock';
import { useApp } from './AppContext';
import { PrayerSessionContext, useSessionState } from './prayerSessionContext';

/** Holds the prayer session above all screens. */
export function PrayerSessionProvider({ children }: { children: ReactNode }) {
    const { language, speechRate, audioEnabled } = useApp();
    const [player] = useState(() => new SpeechPlayer('rosary'));
    const [session] = useState(() => new PrayerSession({
        player,
        openScript: openRosaryScript,
        loadStep: todaysStep,
        saveStep: (mysteryType, currentStepIndex, savedIn) => savePrayerProgress({ mysteryType, currentStepIndex, language: savedIn }),
        onFinished: (mysteryType) => recordRosaryCompletion(mysteryType),
    }, language, speechRate));

    useEffect(() => player.setEnabled(audioEnabled), [player, audioEnabled]);
    useEffect(() => session.setLanguage(language), [session, language]);
    useEffect(() => session.setRate(speechRate), [session, speechRate]);

    // Before stored data is changed the audio stops; after a reset or its undo, the prayer starts from what is stored now
    useEffect(() => subscribeToData(['audio'], () => session.pause()), [session]);
    useEffect(() => subscribeToData(['progress'], () => session.reload()), [session]);

    return (
        <PrayerSessionContext.Provider value={session}>
            <WhilePraying />
            {children}
        </PrayerSessionContext.Provider>
    );
}

/** While a prayer is being said, the screen stays on and no update interrupts it. */
function WhilePraying() {
    const isPlaying = useSessionState().status === 'playing';
    useInUse(isPlaying);
    useEffect(() => {
        if (!isPlaying) return;
        let isOver = false;
        const release = () => void wakeLockManager.release();
        void wakeLockManager.request().then(() => { if (isOver) release(); });
        return () => {
            isOver = true;
            release();
        };
    }, [isPlaying]);
    return null;
}
