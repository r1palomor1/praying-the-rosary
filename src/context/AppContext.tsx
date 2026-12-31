import { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Announcement, Language, MeditationSilence, MysterySetType, PrayerVoice, ReadingVoices, UserSession, VoiceNames } from '../types';
import { getTodaysMystery } from '../utils/mysterySelector';
import { localISODate } from '../utils/dates';
import { subscribeToData } from '../data-safety/dataEvents';
import {
    loadUsedSettings, saveSettings, getDefaultSettings, loadSession, saveSession, clearSession as clearStoredSession, loadPrayerProgress, type UsedSettings,
} from '../utils/storage';
import { hasNoLanguageYet } from '../utils/firstLanguage';
import { putAwayOtherMysteries } from '../utils/unfinishedRosary';
import { requestAudio, stopAudioOf, type AudioOwner } from '../audio/audioOwner';
import { ttsManager } from '../utils/ttsManager';
import { allowScreenOn } from '../utils/wakeLock';
import { readingVoice } from '../voices/readingVoice';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';

/** Who speaks, and what to do when something else begins to speak. */
interface Speaker {
    owner: AudioOwner;
    onLost?: () => void;
}

interface AppContextType {
    // Settings
    language: Language;
    setLanguage: (lang: Language) => void;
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
    announcement: Announcement;
    setAnnouncement: (announcement: Announcement) => void;
    prayerVoice: PrayerVoice;
    setPrayerVoice: (voice: PrayerVoice) => void;
    voiceNames: VoiceNames;
    setVoiceNames: (names: VoiceNames) => void;
    readingVoices: ReadingVoices;
    setReadingVoices: (voices: ReadingVoices) => void;
    keepScreenOn: boolean;
    setKeepScreenOn: (keep: boolean) => void;
    beadVibration: boolean;
    setBeadVibration: (isOn: boolean) => void;
    /** In seconds, after a mystery was announced. */
    meditationSilence: MeditationSilence;
    setMeditationSilence: (seconds: MeditationSilence) => void;
    /** With the voice of the phone, and never while it is locked. */
    readIntentions: boolean;
    setReadIntentions: (isOn: boolean) => void;

    // Debug
    debugOpen: boolean;
    setDebugOpen: (isOpen: boolean) => void;

    // Session
    currentMysterySet: MysterySetType;
    setCurrentMysterySet: (type: MysterySetType) => void;
    isSessionActive: boolean;
    startNewSession: (mysteryType?: MysterySetType) => void;
    resumeSession: () => void;
    completeSession: () => void;
    clearSession: () => void;

    // Audio
    isPlaying: boolean;
    playAudio: (
        textOrSegments: string | { text: string; gender: 'female' | 'male'; rate?: number; postPause?: number }[],
        onEnd?: () => void,
        speaker?: Speaker
    ) => void;
    /** Stops only what this owner says. */
    stopAudio: (owner?: AudioOwner) => void;
    currentEngine: string;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
    // Settings state. Read at once, so that the defaults can never be saved over what someone chose.
    const [isFirstVisit] = useState(hasNoLanguageYet);
    const [firstSettings] = useState(() => loadUsedSettings(getDefaultSettings()));
    const [language, setLanguageState] = useState(firstSettings.language);
    const [theme, setTheme] = useState<'light' | 'dark'>(firstSettings.theme);
    const [audioEnabled, setAudioEnabled] = useState(firstSettings.audioEnabled);
    const [volume, setVolumeState] = useState(firstSettings.volume);
    const [speechRate, setSpeechRateState] = useState(firstSettings.speechRate);
    const [fontSize, setFontSizeState] = useState(firstSettings.fontSize);
    const [mysteryLayout, setMysteryLayout] = useState(firstSettings.mysteryLayout);
    const [announcement, setAnnouncement] = useState(firstSettings.announcement);
    const [prayerVoice, setPrayerVoice] = useState(firstSettings.prayerVoice);
    const [voiceNames, setVoiceNames] = useState(firstSettings.voiceNames);
    const [readingVoices, setReadingVoices] = useState(firstSettings.readingVoices);
    const [keepScreenOn, setKeepScreenOn] = useState(firstSettings.keepScreenOn);
    const [beadVibration, setBeadVibration] = useState(firstSettings.beadVibration);
    const [meditationSilence, setMeditationSilence] = useState(firstSettings.meditationSilence);
    const [readIntentions, setReadIntentions] = useState(firstSettings.readIntentions);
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
    const [isSessionActive, setIsSessionActive] = useState(false);

    // Audio state
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentEngine, setCurrentEngine] = useState('initializing');

    const settings: UsedSettings = { language, theme, audioEnabled, volume, speechRate, fontSize, mysteryLayout, announcement, prayerVoice, voiceNames, readingVoices, keepScreenOn, beadVibration, meditationSilence, readIntentions };
    const latestSettings = useRef(settings);
    useEffect(() => { latestSettings.current = settings; });

    // Read the settings again after an import, its undo or a restore
    useEffect(() => subscribeToData(['settings'], () => {
        if (hasNoLanguageYet()) {
            // A restore point from before the first settings were saved has none. The present ones stay.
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
        setAnnouncement(stored.announcement);
        setPrayerVoice(stored.prayerVoice);
        setVoiceNames(stored.voiceNames);
        setReadingVoices(stored.readingVoices);
        setKeepScreenOn(stored.keepScreenOn);
        setBeadVibration(stored.beadVibration);
        setMeditationSilence(stored.meditationSilence);
        setReadIntentions(stored.readIntentions);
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
                setIsSessionActive(true);
            }
            // Note: We don't clear the session if it's a different mystery from today
            // This allows users to manually select and resume it
        }
        // Note: We intentionally DON'T clear old sessions from previous days
        // They will be preserved so users can resume unfinished mysteries
        // Old sessions will be cleared when today's mystery is completed
    }, []);

    // Save settings whenever they change, and at once for someone new: they start in the language of their phone
    const settingsText = JSON.stringify(settings);
    const savedText = useRef(isFirstVisit ? '' : settingsText);
    useEffect(() => {
        if (savedText.current === settingsText) return;
        savedText.current = settingsText;
        saveSettings(JSON.parse(settingsText) as UsedSettings);
    }, [settingsText]);

    // Configure audio player
    useEffect(() => {
        ttsManager.setLanguage(language);
        ttsManager.setVolume(volume);
        ttsManager.setSpeechRate(speechRate);
    }, [language, volume, speechRate]);
    useEffect(() => ttsManager.setVoiceNames(voiceNames), [voiceNames]);
    useEffect(() => readingVoice.setVoices(readingVoices), [readingVoices]);
    useEffect(() => allowScreenOn(keepScreenOn), [keepScreenOn]);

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
            // The app does not use these two numbers any more, but the app of before still reads them
            const stored = loadSession();
            const isSame = stored?.date === localISODate() && !stored.completed && stored.mysterySetType === currentMysterySet;
            const session: UserSession = {
                date: localISODate(),
                mysterySetType: currentMysterySet,
                currentMysteryNumber: isSame ? stored.currentMysteryNumber : 1,
                currentBeadNumber: isSame ? stored.currentBeadNumber : 0,
                completed: false,
                language
            };
            saveSession(session);
        }
    }, [isSessionActive, currentMysterySet, language]);

    // After a reset or its Undo, follow what is stored now
    useEffect(() => subscribeToData(['progress'], () => {
        const session = loadSession();
        const isActive = session !== null && session.date === localISODate() && !session.completed && session.mysterySetType === currentMysterySet;
        setIsSessionActive(isActive);
    }), [currentMysterySet]);

    // Language setter
    const setLanguage = (lang: Language) => {
        setLanguageState(lang);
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
        setIsSessionActive(true);
    };

    const resumeSession = () => {
        const session = loadSession();
        if (session && session.date === localISODate() && !session.completed) {
            setCurrentMysterySet(session.mysterySetType);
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
    };

    // Audio controls
    const playAudio = (
        textOrSegments: string | { text: string; gender: 'female' | 'male'; rate?: number; postPause?: number }[],
        onEnd?: () => void,
        { owner, onLost }: Speaker = { owner: 'app' }
    ) => {
        if (audioEnabled) {
            ttsManager.setLanguage(language);
            ttsManager.setVolume(volume);
            const segments = typeof textOrSegments === 'string' ? [{ text: textOrSegments, gender: 'female' as const }] : textOrSegments;
            const token = requestAudio(owner, {
                onLost: () => {
                    setIsPlaying(false);
                    onLost?.();
                }
            });
            // The person's speed, unless a segment has its own
            token.speak(segments.map(s => ({ ...s, rate: ('rate' in s && s.rate) || speechRate })), () => {
                setIsPlaying(false);
                onEnd?.();
            });
            setIsPlaying(true);
        }
    };

    const stopAudio = (owner: AudioOwner = 'app') => {
        stopAudioOf(owner);
        setIsPlaying(false);
    };

    const value: AppContextType = {
        language,
        setLanguage,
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
        announcement,
        setAnnouncement,
        prayerVoice,
        setPrayerVoice,
        voiceNames,
        setVoiceNames,
        readingVoices,
        setReadingVoices,
        keepScreenOn,
        setKeepScreenOn,
        beadVibration,
        setBeadVibration,
        meditationSilence,
        setMeditationSilence,
        readIntentions,
        setReadIntentions,
        setMysteryLayout,
        debugOpen,
        setDebugOpen,
        currentMysterySet,
        setCurrentMysterySet,
        isSessionActive,
        startNewSession,
        resumeSession,
        completeSession,
        clearSession,
        isPlaying,
        playAudio,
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
