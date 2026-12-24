import { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Language, MysterySetType, UserSession } from '../types';
import { getTodaysMystery } from '../utils/mysterySelector';
import { localISODate } from '../utils/dates';
import { subscribeToData } from '../data-safety/dataEvents';
import {
    loadUsedSettings, saveSettings, getDefaultSettings, loadSession, saveSession, clearSession as clearStoredSession, loadPrayerProgress, type UsedSettings,
} from '../utils/storage';
import { needsLanguageChoice } from '../utils/firstLanguage';
import { putAwayOtherMysteries } from '../utils/unfinishedRosary';
import { ttsManager } from '../utils/ttsManager';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';

interface AppContextType {
    // Settings
    language: Language;
    setLanguage: (lang: Language) => void;
    /** False only for someone new, until they choose. */
    isLanguageChosen: boolean;
    theme: 'light' | 'dark';
    toggleTheme: () => void;
    audioEnabled: boolean;
    setAudioEnabled: (enabled: boolean) => void;
    volume: number;
    setVolume: (volume: number) => void;
    speechRate: number;
    setSpeechRate: (rate: number) => void;
    fontSize: 'normal' | 'large' | 'xl';
    setFontSize: (size: 'normal' | 'large' | 'xl') => void;
    mysteryLayout: 'classic' | 'cinematic';
    setMysteryLayout: (layout: 'classic' | 'cinematic') => void;

    // Debug
    debugOpen: boolean;
    setDebugOpen: (isOpen: boolean) => void;

    // Session
    currentMysterySet: MysterySetType;
    setCurrentMysterySet: (type: MysterySetType) => void;
    currentMysteryNumber: number;
    setCurrentMysteryNumber: (num: number) => void;
    currentBeadNumber: number;
    setCurrentBeadNumber: (num: number) => void;
    isSessionActive: boolean;
    startNewSession: (mysteryType?: MysterySetType) => void;
    resumeSession: () => void;
    completeSession: () => void;
    clearSession: () => void;

    // Audio
    isPlaying: boolean;
    playAudio: (
        textOrSegments: string | { text: string; gender: 'female' | 'male'; rate?: number; postPause?: number }[],
        onEnd?: () => void
    ) => void;
    pauseAudio: () => void;
    stopAudio: () => void;
    currentEngine: string;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
    // Settings state. Read at once, so that the defaults can never be saved over what someone chose.
    const [isLanguageChosen, setIsLanguageChosen] = useState(() => !needsLanguageChoice());
    const [firstSettings] = useState(() => loadUsedSettings(getDefaultSettings()));
    const [language, setLanguageState] = useState(firstSettings.language);
    const [theme, setTheme] = useState<'light' | 'dark'>(firstSettings.theme);
    const [audioEnabled, setAudioEnabled] = useState(firstSettings.audioEnabled);
    const [volume, setVolumeState] = useState(firstSettings.volume);
    const [speechRate, setSpeechRateState] = useState(firstSettings.speechRate);
    const [fontSize, setFontSizeState] = useState(firstSettings.fontSize);
    const [mysteryLayout, setMysteryLayout] = useState(firstSettings.mysteryLayout);
    const [debugOpen, setDebugOpen] = useState(false);

    // Session state
    // Load last active mystery from storage, ONLY if it was set 'today' AND matches today's recommended mystery
    const [currentMysterySet, setCurrentMysterySet] = useState<MysterySetType>(() => {
        const todaysMystery = getTodaysMystery();

        try {
            const savedDate = localStorage.getItem('last_active_date');
            const today = localISODate();

            // If the saved mystery is from TODAY, we respect it (user manually selected it or refreshed)
            if (savedDate === today) {
                const saved = localStorage.getItem('last_active_mystery');
                if (saved && ['joyful', 'sorrowful', 'glorious', 'luminous'].includes(saved)) {
                    // Check if this mystery actually has progress!
                    // If user cleared it, we shouldn't force them back to an empty state
                    const progress = loadPrayerProgress(saved as MysterySetType);
                    if (progress) {
                        // IMPORTANT: Only use saved mystery if it's today's recommended mystery
                        // OR if today's mystery is already complete
                        const todaysProgress = loadPrayerProgress(todaysMystery);
                        const todaysEngine = todaysProgress ? new PrayerFlowEngine(todaysMystery as any, 'en') : null;
                        if (todaysEngine && todaysProgress) {
                            todaysEngine.jumpToStep(todaysProgress.currentStepIndex);
                        }
                        const todaysComplete = todaysEngine ? todaysEngine.getProgress() >= 99 : false;

                        // If today's mystery is complete, allow switching to other mysteries
                        // Otherwise, force today's mystery
                        if (saved === todaysMystery || todaysComplete) {
                            return saved as MysterySetType;
                        }
                    }
                }
            }
        } catch (e) {
            console.error('Error loading last mystery', e);
        }
        // Default to the canonical mystery of the day
        return todaysMystery;
    });
    const [currentMysteryNumber, setCurrentMysteryNumber] = useState(1);
    const [currentBeadNumber, setCurrentBeadNumber] = useState(0);
    const [isSessionActive, setIsSessionActive] = useState(false);

    // Audio state
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentEngine, setCurrentEngine] = useState('initializing');

    const settings: UsedSettings = { language, theme, audioEnabled, volume, speechRate, fontSize, mysteryLayout };
    const latestSettings = useRef(settings);
    useEffect(() => { latestSettings.current = settings; });

    // Read the settings again after an import, its undo or a restore
    useEffect(() => subscribeToData(['settings'], () => {
        if (needsLanguageChoice()) {
            // A restore point from before the first choice has no settings. The present ones stay.
            saveSettings(latestSettings.current);
            return;
        }
        const stored = loadUsedSettings(latestSettings.current);
        setLanguageState(stored.language);
        setTheme(stored.theme);
        setAudioEnabled(stored.audioEnabled);
        setVolumeState(stored.volume);
        setSpeechRateState(stored.speechRate);
        setFontSizeState(stored.fontSize);
        setMysteryLayout(stored.mysteryLayout);
    }), []);

    // Whatever was playing has been stopped, because stored data is about to change
    useEffect(() => subscribeToData(['audio'], () => setIsPlaying(false)), []);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', 'dark');

        // Helper for session validation
        const todaysMystery = getTodaysMystery();
        // setCurrentMysterySet(todaysMystery); // Disabled to allow persistence

        // Check for existing session
        const session = loadSession();
        if (session && session.date === localISODate() && !session.completed) {
            // Session is from today - restore it if it matches today's mystery
            if (session.mysterySetType === todaysMystery) {
                setCurrentMysteryNumber(session.currentMysteryNumber);
                setCurrentBeadNumber(session.currentBeadNumber);
                setIsSessionActive(true);
            }
            // Note: We don't clear the session if it's a different mystery from today
            // This allows users to manually select and resume it
        }
        // Note: We intentionally DON'T clear old sessions from previous days
        // They will be preserved so users can resume unfinished mysteries
        // Old sessions will be cleared when today's mystery is completed
    }, []);

    // Save settings whenever they change, but nothing before someone new has chosen a language
    const settingsText = JSON.stringify(settings);
    const savedText = useRef(isLanguageChosen ? settingsText : '');
    useEffect(() => {
        if (!isLanguageChosen || savedText.current === settingsText) return;
        savedText.current = settingsText;
        saveSettings(JSON.parse(settingsText) as UsedSettings);
    }, [isLanguageChosen, settingsText]);

    // Configure audio player
    useEffect(() => {
        ttsManager.setLanguage(language);
        ttsManager.setVolume(volume);
        ttsManager.setSpeechRate(speechRate);
    }, [language, volume, speechRate]);

    // Apply font size to document whenever it changes
    useEffect(() => {
        document.documentElement.setAttribute('data-font-size', fontSize);
    }, [fontSize]);

    // Poll current engine status
    useEffect(() => {
        const updateEngine = () => {
            setCurrentEngine(ttsManager.getCurrentEngine());
        };

        // Update immediately
        updateEngine();

        // Then poll every second
        const interval = setInterval(updateEngine, 1000);
        return () => clearInterval(interval);
    }, []);

    // Save current mystery set whenever it changes
    useEffect(() => {
        localStorage.setItem('last_active_mystery', currentMysterySet);
        localStorage.setItem('last_active_date', localISODate());
    }, [currentMysterySet]);

    // Save session whenever it changes
    useEffect(() => {
        if (isSessionActive) {
            const session: UserSession = {
                date: localISODate(),
                mysterySetType: currentMysterySet,
                currentMysteryNumber: currentMysteryNumber as 1 | 2 | 3 | 4 | 5,
                currentBeadNumber: currentBeadNumber as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
                completed: false,
                language
            };
            saveSession(session);
        }
    }, [isSessionActive, currentMysterySet, currentMysteryNumber, currentBeadNumber, language]);

    // After a reset or its Undo, follow what is stored now
    useEffect(() => subscribeToData(['progress'], () => {
        const session = loadSession();
        const isActive = session !== null && session.date === localISODate() && !session.completed && session.mysterySetType === currentMysterySet;
        setCurrentMysteryNumber(isActive ? session.currentMysteryNumber : 1);
        setCurrentBeadNumber(isActive ? session.currentBeadNumber : 0);
        setIsSessionActive(isActive);
    }), [currentMysterySet]);

    // Language setter
    const setLanguage = (lang: Language) => {
        setLanguageState(lang);
        setIsLanguageChosen(true);
    };

    // Theme toggle - DISABLED: App is dark mode only
    const toggleTheme = () => {
        // Do nothing - dark mode only
        // Force dark theme
        setTheme('dark');
        document.documentElement.setAttribute('data-theme', 'dark');
    };

    // Volume setter
    const setVolume = (vol: number) => {
        const clampedVolume = Math.max(0, Math.min(1, vol));
        setVolumeState(clampedVolume);
        ttsManager.setVolume(clampedVolume);
    };

    // Speech rate setter
    const setSpeechRate = (rate: number) => {
        const clampedRate = Math.max(0.5, Math.min(2.0, rate));
        setSpeechRateState(clampedRate);

        // Update TTS manager
        ttsManager.setSpeechRate(clampedRate);

        // Persist to localStorage
        const settings = JSON.parse(localStorage.getItem('app_settings') || '{}');
        settings.speechRate = clampedRate;
        localStorage.setItem('app_settings', JSON.stringify(settings));
    };

    // Session management
    const startNewSession = (mysteryType?: MysterySetType) => {
        const type = mysteryType || getTodaysMystery();
        setCurrentMysterySet(type);
        setCurrentMysteryNumber(1);
        setCurrentBeadNumber(0);
        setIsSessionActive(true);
    };

    const resumeSession = () => {
        const session = loadSession();
        if (session && session.date === localISODate() && !session.completed) {
            setCurrentMysterySet(session.mysterySetType);
            setCurrentMysteryNumber(session.currentMysteryNumber);
            setCurrentBeadNumber(session.currentBeadNumber);
            setIsSessionActive(true);
        }
    };

    const completeSession = () => {
        const session: UserSession = {
            date: localISODate(),
            mysterySetType: currentMysterySet,
            currentMysteryNumber: 5,
            currentBeadNumber: 10,
            completed: true,
            language
        };
        saveSession(session);
        setIsSessionActive(false);

        // Put away unfinished mysteries from previous days
        // But DON'T clear the current mystery's progress - keep it at completion step
        // so we can detect it's complete when user presses Pray again
        putAwayOtherMysteries(currentMysterySet);
    };

    const clearSession = () => {
        clearStoredSession();
        setIsSessionActive(false);
        setCurrentMysteryNumber(1);
        setCurrentBeadNumber(0);
    };

    // Audio controls
    const playAudio = (
        textOrSegments: string | { text: string; gender: 'female' | 'male'; rate?: number; postPause?: number }[],
        onEnd?: () => void
    ) => {
        if (audioEnabled) {
            // Configure with specific onEnd if provided, otherwise default
            ttsManager.setLanguage(language);
            ttsManager.setVolume(volume);
            ttsManager.setOnEnd(() => {
                setIsPlaying(false);
                if (onEnd) onEnd();
            });

            if (typeof textOrSegments === 'string') {
                // For simple string, use default rate
                ttsManager.speakSegments([{ text: textOrSegments, gender: 'female', rate: speechRate }]);
            } else {
                // For segments, inject default rate if missing
                const segmentsWithRate = textOrSegments.map(s => ({
                    ...s,
                    rate: s.rate || speechRate
                }));
                ttsManager.speakSegments(segmentsWithRate);
            }
            setIsPlaying(true);
        }
    };

    const pauseAudio = () => {
        // Check if currently paused - if so, resume
        if (!ttsManager.isSpeaking()) {
            ttsManager.resume();
            setIsPlaying(true);
        } else {
            // Otherwise, pause
            ttsManager.pause();
            setIsPlaying(false);
        }
    };

    const stopAudio = () => {
        ttsManager.stop();
        setIsPlaying(false);
    };

    const value: AppContextType = {
        language,
        setLanguage,
        isLanguageChosen,
        theme,
        toggleTheme,
        audioEnabled,
        setAudioEnabled,
        volume,
        setVolume,
        speechRate,
        setSpeechRate,
        fontSize,
        setFontSize: setFontSizeState,
        mysteryLayout,
        setMysteryLayout,
        debugOpen,
        setDebugOpen,
        currentMysterySet,
        setCurrentMysterySet,
        currentMysteryNumber,
        setCurrentMysteryNumber,
        currentBeadNumber,
        setCurrentBeadNumber,
        isSessionActive,
        startNewSession,
        resumeSession,
        completeSession,
        clearSession,
        isPlaying,
        playAudio,
        pauseAudio,
        stopAudio,
        currentEngine
    };

    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
    const context = useContext(AppContext);
    if (context === undefined) {
        throw new Error('useApp must be used within an AppProvider');
    }
    return context;
}
