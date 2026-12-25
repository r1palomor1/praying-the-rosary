import { useLayoutEffect, useMemo } from 'react';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import { rosaryIntro } from '../engine/rosaryScript';
import type { Language, MysterySetType } from '../types';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { todaysStep } from '../utils/storage';

const WORDS = {
    en: { reflection: 'Reflection', fruit: 'Fruit', of: 'of' },
    es: { reflection: 'Reflexión', fruit: 'Fruto', of: 'de' },
};

/** What is being prayed, in one line under the title of the card. */
function describe(mysteryType: MysterySetType, stepIndex: number, language: Language): string | null {
    const engine = new PrayerFlowEngine(mysteryType, language);
    engine.jumpToStep(stepIndex);
    const step = engine.getCurrentStep();
    if (step.type === 'complete') return null;
    const words = WORDS[language];
    const fruit = engine.getCurrentDecadeInfo()?.fruit;
    const parts = [step.title];
    if (step.type === 'decade_announcement') parts.push(words.reflection);
    if (step.hailMaryNumber) parts.push(`${step.hailMaryNumber} ${words.of} 10`);
    if (fruit && parts.length > 1) parts.push(`${words.fruit}: ${fruit}`);
    return parts.join(' • ');
}

/** The Rosary's play button on the first screen. It controls the same session as the prayer screen. */
export function useRosaryQuickPlay(mysteryType: MysterySetType, language: Language) {
    const session = usePrayerSession();
    const state = useSessionState();
    const isOpen = state.prayerId === mysteryType;
    const isPlaying = isOpen && state.status === 'playing';
    const stepIndex = isOpen ? state.stepIndex : todaysStep(mysteryType);

    // The prayer may have been changed elsewhere since it was open here
    useLayoutEffect(() => session.open(mysteryType), [session, mysteryType]);

    const currentSubtitle = useMemo(() => {
        if (!isPlaying) return null;
        return state.part === 'intro' ? rosaryIntro(mysteryType, language).title : describe(mysteryType, stepIndex, language);
    }, [isPlaying, state.part, mysteryType, stepIndex, language]);

    return {
        isPlaying,
        currentSubtitle,
        progressPercentage: isOpen && session.totalSteps > 1 ? (stepIndex / (session.totalSteps - 1)) * 100 : 0,
        play: () => {
            // The app may have been open since yesterday, so look again
            session.open(mysteryType);
            session.play(session.getState().stepIndex === 0 ? { intro: rosaryIntro(mysteryType, language).text } : {});
        },
        stop: () => session.pause(),
    };
}
