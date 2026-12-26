import { useEffect } from 'react';
import { connectLockScreen, showOnLockScreen } from '../audio/mediaSession';
import { useApp } from '../context/AppContext';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import type { Language, MysterySetType } from '../types';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';

const ADJECTIVES: Record<Language, Record<MysterySetType, string>> = {
    en: { joyful: 'Joyful', luminous: 'Luminous', sorrowful: 'Sorrowful', glorious: 'Glorious' },
    es: { joyful: 'Gozoso', luminous: 'Luminoso', sorrowful: 'Doloroso', glorious: 'Glorioso' },
};
const ORDINALS: Record<Language, string[]> = {
    en: ['1st', '2nd', '3rd', '4th', '5th'],
    es: ['1.er', '2.º', '3.er', '4.º', '5.º'],
};
const ARTIST = { en: 'Praying the Rosary', es: 'Rezando el Rosario' };

/** "3rd Glorious Mystery — The Descent of the Holy Spirit", and under it the prayer. */
function describePrayer(mysteryType: MysterySetType, stepIndex: number, language: Language) {
    const engine = new PrayerFlowEngine(mysteryType, language);
    engine.jumpToStep(stepIndex);
    const step = engine.getCurrentStep();
    const decade = engine.getCurrentDecadeInfo();
    const picture = decade?.imageUrl ?? step.imageUrl;
    const prayer = step.hailMaryNumber ? `${step.title} ${step.hailMaryNumber}/10` : step.title ?? '';
    const number = decade && ORDINALS[language][decade.number - 1];
    const adjective = ADJECTIVES[language][mysteryType];
    return {
        title: decade ? `${language === 'en' ? `${number} ${adjective} Mystery` : `${number} Misterio ${adjective}`} — ${decade.title}` : prayer,
        album: decade && step.type !== 'decade_announcement' ? prayer : engine.getMysteryName(),
        artist: ARTIST[language],
        picture: typeof picture === 'object' ? picture.md : picture,
    };
}

/**
 * Shows the prayer on the lock screen and lets it be stopped and continued there.
 * Only for recordings: the phone does not treat its own voice as music.
 * `isHere`: a screen is open on which the voice may be heard.
 */
export function useLockScreen(isHere: boolean): void {
    const session = usePrayerSession();
    const { prayerId, stepIndex, status, part } = useSessionState();
    const { language, prayerVoice } = useApp();
    const isShown = isHere && prayerId !== null && prayerVoice === 'recorded' && part !== 'blessing' && (status === 'playing' || status === 'paused');

    useEffect(() => {
        if (!isShown) return;
        return connectLockScreen({
            play: () => session.resume(),
            pause: () => session.pause(),
            // They stop the voice, as the same buttons in the app do
            previoustrack: () => session.previous(),
            nexttrack: () => session.next(),
        });
    }, [isShown, session]);

    useEffect(() => {
        if (isShown && prayerId) showOnLockScreen({ ...describePrayer(prayerId, stepIndex, language), isPlaying: status === 'playing' });
    }, [isShown, prayerId, stepIndex, language, status]);
}
