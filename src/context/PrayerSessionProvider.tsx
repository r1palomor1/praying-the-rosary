import { useEffect, useState, type ReactNode } from 'react';
import { ClipPlayer } from '../audio/clipPlayer';
import { subscribeToData } from '../data-safety/dataEvents';
import { PrayerSession } from '../engine/prayerSession';
import { openRosaryScript } from '../engine/rosaryScript';
import { useInUse } from '../pwa/inUse';
import { recordRosaryCompletion } from '../services/completions';
import { useIntentions } from '../services/intentions';
import { todaysStep, savePrayerProgress } from '../utils/storage';
import { useScreenOn } from '../utils/wakeLock';
import { useApp } from './AppContext';
import { PrayerSessionContext, useSessionState } from './prayerSessionContext';

/** Holds the prayer session above all screens. */
export function PrayerSessionProvider({ children }: { children: ReactNode }) {
    const { language, speechRate, audioEnabled, announcement, prayerVoice, meditationSilence, readIntentions } = useApp();
    const intentions = useIntentions();
    const [player] = useState(() => new ClipPlayer('rosary'));
    const [session] = useState(() => new PrayerSession({
        player,
        openScript: openRosaryScript,
        loadStep: todaysStep,
        saveStep: (mysteryType, currentStepIndex, savedIn) => savePrayerProgress({ mysteryType, currentStepIndex, language: savedIn }),
        onFinished: (mysteryType) => recordRosaryCompletion(mysteryType),
    }, language, speechRate, announcement));

    useEffect(() => player.setEnabled(audioEnabled), [player, audioEnabled]);
    useEffect(() => {
        player.setRecorded(prayerVoice === 'recorded');
        player.prepare(language);
    }, [player, prayerVoice, language]);
    useEffect(() => session.setLanguage(language), [session, language]);
    useEffect(() => session.setRate(speechRate), [session, speechRate]);
    useEffect(() => session.setAnnouncement(announcement), [session, announcement]);
    useEffect(() => session.setMeditationSilence(meditationSilence), [session, meditationSilence]);
    useEffect(() => {
        session.setIntentions(readIntentions ? intentions.filter(({ state }) => state === 'active').map(({ id, text }) => ({ id, text })) : []);
    }, [session, readIntentions, intentions]);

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
    useScreenOn(isPlaying);
    return null;
}
