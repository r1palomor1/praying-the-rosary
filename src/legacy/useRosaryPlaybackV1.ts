/** Quick play of the Rosary before Phase 2.1, for `prayer_engine_v2` = 'false'. Deleted in Phase 7.3. */
import { useState, useRef, useCallback, useEffect } from 'react';
import { PrayerFlowEngine, type MysteryType } from '../utils/prayerFlowEngine';
import { useApp } from '../context/AppContext';
import { subscribeToData, dataVersion } from '../data-safety/dataEvents';
import { recordRosaryCompletion } from '../services/completions';
import { rosaryIntro } from '../engine/rosaryScript';
import type { Language } from '../types';
import { savePrayerProgress, todaysStep } from '../utils/storage';

interface UseRosaryPlaybackOptions {
    onComplete?: () => void;
    /** Something else began to speak. */
    onLost?: () => void;
    autoStart?: boolean;
}

/** Prayers in progress were reset, or stored data is about to change. */
const STOP_ON = ['progress', 'audio'] as const;

export function useRosaryPlaybackV1(mysteryType: MysteryType, options: UseRosaryPlaybackOptions = {}) {
    const { language, playAudio, stopAudio } = useApp();
    const { onComplete, onLost, autoStart = false } = options;

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentSubtitle, setCurrentSubtitle] = useState<string | null>(null);
    const [currentStepIndex, setCurrentStepIndex] = useState(() => todaysStep(mysteryType));
    const isPlayingRef = useRef(false);
    const playbackIdRef = useRef(0);
    const startedVersionRef = useRef(0);

    // Create engine and update when language changes
    const engineRef = useRef(new PrayerFlowEngine(mysteryType, language));

    // Update engine when language changes
    useEffect(() => {
        engineRef.current = new PrayerFlowEngine(mysteryType, language);
        // Restore current position
        if (currentStepIndex > 0) {
            engineRef.current.jumpToStep(currentStepIndex);
        }
    }, [language, mysteryType, currentStepIndex]);

    // Get audio text for a step
    const getAudioText = useCallback((step: any): string => {
        if (!step || !step.text) return '';

        // For decade announcements, include title, reflection, fruit, and scripture
        if (step.type === 'decade_announcement') {
            const engine = engineRef.current;
            const decadeInfo = engine.getCurrentDecadeInfo();
            const reflectionLabel = language === 'es' ? 'Reflexión' : 'Reflection';
            let text = `${step.title}. ${reflectionLabel}. ${step.text}`;

            if (decadeInfo) {
                if (decadeInfo.fruit) {
                    const fruitLabel = language === 'es' ? 'Fruto del misterio: ' : 'Fruit of the mystery: ';
                    text += `. ${fruitLabel}${decadeInfo.fruit}`;
                }
                if (decadeInfo.scripture) {
                    const scriptureLabel = language === 'es' ? 'Lectura: ' : 'Scripture: ';
                    text += `. ${scriptureLabel}${decadeInfo.scripture.text}`;
                }
            }
            return text;
        }

        // For litany, build complete text from all invocations
        if (step.type === 'litany_of_loreto' && step.litanyData) {
            const data = step.litanyData;
            const parts: string[] = [];

            // Add all petitions and invocations
            [...data.initial_petitions].forEach((item: any) => {
                parts.push(`${item.call}. ${item.response}`);
            });

            [...data.trinity_invocations, ...data.mary_invocations, ...data.agnus_dei].forEach((item: any) => {
                parts.push(`${item.call}. ${item.response}`);
            });

            return parts.join('. ');
        }

        // Check for Hail Mary fruit announcement in audio (every other Hail Mary)
        const isEnabled = localStorage.getItem('announce_fruit_in_decades') === 'true';
        const stepContext = step as any;
        if (isEnabled && step.type === 'decade_hail_mary' && stepContext.hailMaryNumber && stepContext.hailMaryNumber % 2 === 1) {
            const engine = engineRef.current;
            const currentDecadeInfo = engine.getCurrentDecadeInfo();
            if (currentDecadeInfo?.fruit) {
                const prefix = language === 'es' ? 'Meditando en' : 'Meditating on';
                return `${prefix} ${currentDecadeInfo.fruit}. ${step.text}`;
            }
        }

        // For all other prayers, just use the text as-is
        // (We don't split into call/response for background playback - simpler)
        return step.text;
    }, [language]);

    // Save progress helper
    const saveProgress = useCallback((stepIndex: number) => {
        const progress = {
            mysteryType,
            currentStepIndex: stepIndex,
            language
        };
        savePrayerProgress(progress);
    }, [mysteryType, language]);

    const handleLost = useCallback(() => {
        setIsPlaying(false);
        isPlayingRef.current = false;
        playbackIdRef.current++;
        setCurrentSubtitle(null);
        onLost?.();
    }, [onLost]);

    // Recursive playback function
    const playSequence = useCallback((stepIndex: number) => {
        if (!isPlayingRef.current) return;
        // Also stops when this screen is no longer open
        if (startedVersionRef.current !== dataVersion(STOP_ON)) return;

        const currentPlaybackId = playbackIdRef.current;
        const engine = engineRef.current;
        engine.jumpToStep(stepIndex);
        const step = engine.getCurrentStep();

        if (!step) {
            setIsPlaying(false);
            isPlayingRef.current = false;
            return;
        }

        setCurrentStepIndex(stepIndex);
        saveProgress(stepIndex); // Save progress at each step

        // Check if complete
        if (step.type === 'complete') {
            // Before the blessing: whatever happens during it, the Rosary counts
            recordRosaryCompletion(mysteryType);
            setCurrentSubtitle(null);
            const completionText = language === 'es'
                ? 'Has completado el Santo Rosario. Que Dios te bendiga por tu fiel devoción.'
                : 'You have completed the Holy Rosary. May God bless you for your faithful devotion.';

            playAudio(completionText, () => {
                setIsPlaying(false);
                isPlayingRef.current = false;
                onComplete?.();
            }, { owner: 'app', onLost: handleLost });
            return;
        }

        const audioText = getAudioText(step);

        let subtitleText = step.title || '';
        const stepContext = step as any;
        const decadeInfo = engine.getCurrentDecadeInfo();
        const fruitText = decadeInfo?.fruit ? ` • ${language === 'es' ? 'Fruto' : 'Fruit'}: ${decadeInfo.fruit}` : '';

        if (step.type === 'decade_announcement') {
            const reflectionLabel = language === 'es' ? 'Reflexión' : 'Reflection';
            subtitleText = `${step.title} • ${reflectionLabel}${fruitText}`;
        } else if (stepContext.hailMaryNumber !== undefined && stepContext.hailMaryNumber > 0) {
            subtitleText = `${step.title} • ${stepContext.hailMaryNumber} of 10${fruitText}`;
        }
        setCurrentSubtitle(subtitleText);

        playAudio(audioText, () => {
            // Check if playback was cancelled
            if (playbackIdRef.current !== currentPlaybackId) return;
            if (!isPlayingRef.current) return;

            // Move to next step
            const nextStepIndex = stepIndex + 1;
            if (nextStepIndex < engine.getTotalSteps()) {
                setTimeout(() => {
                    // Stopped, or started again, during the short wait
                    if (playbackIdRef.current !== currentPlaybackId) return;
                    playSequence(nextStepIndex);
                }, 500); // Small delay between prayers
            } else {
                setIsPlaying(false);
                isPlayingRef.current = false;
                setCurrentSubtitle(null);
                onComplete?.();
            }
        }, { owner: 'app', onLost: handleLost });
    }, [playAudio, getAudioText, onComplete, saveProgress, mysteryType, language, handleLost]);

    // Start playback
    const play = useCallback(() => {
        // The app may have been open since yesterday, so look again
        const startStepIndex = todaysStep(mysteryType);
        setCurrentStepIndex(startStepIndex);
        startedVersionRef.current = dataVersion(STOP_ON);

        const engine = engineRef.current;
        engine.jumpToStep(startStepIndex);
        const step = engine.getCurrentStep();

        // If already at completion step, just play the blessing
        if (step?.type === 'complete') {
            recordRosaryCompletion(mysteryType);
            setIsPlaying(true);
            isPlayingRef.current = true;
            const completionText = language === 'es'
                ? 'Has completado el Santo Rosario. Que Dios te bendiga por tu fiel devoción.'
                : 'You have completed the Holy Rosary. May God bless you for your faithful devotion.';

            playAudio(completionText, () => {
                setIsPlaying(false);
                isPlayingRef.current = false;
                onComplete?.();
            }, { owner: 'app', onLost: handleLost });
            return;
        }

        setIsPlaying(true);
        isPlayingRef.current = true;
        playbackIdRef.current++;
        playSequence(startStepIndex);
    }, [playSequence, mysteryType, playAudio, language, onComplete, handleLost]);

    // Stop playback
    const stop = useCallback(() => {
        const wasPraying = isPlayingRef.current;
        setIsPlaying(false);
        isPlayingRef.current = false;
        setCurrentSubtitle(null);
        playbackIdRef.current++;
        if (wasPraying) saveProgress(currentStepIndex); // Save position when stopped, but not during the introduction
        stopAudio();
    }, [stopAudio, saveProgress, currentStepIndex]);

    // After a reset, or before stored data is changed: stop, without saving, and show what is stored now
    useEffect(() => subscribeToData(STOP_ON, () => {
        setIsPlaying(false);
        isPlayingRef.current = false;
        playbackIdRef.current++;
        setCurrentSubtitle(null);
        setCurrentStepIndex(todaysStep(mysteryType));
    }), [mysteryType]);

    // Auto-start if requested
    useEffect(() => {
        if (autoStart && !isPlaying) {
            play();
        }
    }, [autoStart]); // Only run on mount

    const progressPercentage = engineRef.current ? (currentStepIndex / (engineRef.current.getTotalSteps() - 1)) * 100 : 0;

    return {
        isPlaying,
        currentStepIndex,
        currentSubtitle,
        play,
        stop,
        progressPercentage,
        engine: engineRef.current
    };
}

/** With the introduction before it. The same interface as `useRosaryQuickPlay`. */
export function useRosaryQuickPlayV1(mysteryType: MysteryType, language: Language) {
    const { playAudio } = useApp();
    const [isActive, setIsActive] = useState(false);
    const [introTitle, setIntroTitle] = useState<string | null>(null);
    const isActiveRef = useRef(false);

    const change = useCallback((active: boolean, title: string | null = null) => {
        isActiveRef.current = active;
        setIsActive(active);
        setIntroTitle(title);
    }, []);
    const end = useCallback(() => change(false), [change]);
    const playback = useRosaryPlaybackV1(mysteryType, { onComplete: end, onLost: end });
    useEffect(() => subscribeToData(STOP_ON, end), [end]);

    return {
        isPlaying: isActive || playback.isPlaying,
        currentSubtitle: playback.currentSubtitle ?? introTitle,
        progressPercentage: playback.progressPercentage,
        play: () => {
            if (playback.currentStepIndex > 0) {
                change(true);
                playback.play();
                return;
            }
            const intro = rosaryIntro(mysteryType, language);
            change(true, intro.title);
            playAudio(intro.phrase.text, () => {
                if (!isActiveRef.current) return;
                setIntroTitle(null);
                playback.play();
            }, { owner: 'app', onLost: end });
        },
        stop: () => {
            end();
            playback.stop();
        },
    };
}
