/**
 * Checkpoint: Stable Web Speech API - December 2025
 * TTS: Web Speech API (browser-native, all platforms)
 */
import { useState, useEffect, lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LanguageSelector } from './components/LanguageSelector';
import { loadPrayerProgress, hasValidPrayerProgress, savePrayerProgress } from './utils/storage';
import { subscribeToData, useDataVersion } from './data-safety/dataEvents';
import { getBiblePlaying } from './hooks/useBiblePlayback';
import { getDailyReadingsPlaying } from './hooks/useDailyReadingsPlayback';
import { PrayerFlowEngine } from './utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from './utils/SacredPrayerFlowEngine';
import { cleanupPrayerHistory } from './utils/cleanupHistory';
import { getTodaysMystery } from './utils/mysterySelector';
import { continueUnfinishedRosary, declineUnfinishedRosary, isCarriedOver, type UnfinishedRosary } from './utils/unfinishedRosary';
import type { MysterySetType } from './types';

// Lazy load screen components for code splitting
const HomeScreen = lazy(() => import('./components/HomeScreen'));
const MysteriesScreen = lazy(() => import('./components/MysteriesScreen'));
const MysteryScreen = lazy(() => import('./components/MysteryScreen'));
const CompletionScreen = lazy(() => import('./components/CompletionScreen'));
const PrayersScreen = lazy(() => import('./components/PrayersScreen'));
const ProgressScreen = lazy(() => import('./components/ProgressScreen'));
const PrayerSelectionScreen = lazy(() => import('./components/PrayerSelectionScreen'));
const SacredPrayersScreen = lazy(() => import('./components/SacredPrayersScreen'));
const SacredCompletionScreen = lazy(() => import('./components/SacredCompletionScreen'));
const DailyReadingsScreen = lazy(() => import('./components/DailyReadingsScreen'));
const BibleInYearScreen = lazy(() => import('./components/BibleInYearScreen'));
const InspirationAIScreen = lazy(() => import('./components/InspirationAIScreen'));
import { DebugPanel } from './components/DebugPanel';

import './styles/index.css';

type AppScreen = 'language' | 'home' | 'mysteries' | 'prayers' | 'prayer' | 'complete' | 'progress' | 'prayer-selection' | 'sacred-prayers' | 'sacred-complete' | 'daily-readings' | 'bible-in-year' | 'inspiration-ai';

function AppContent() {
  const { language, clearSession, completeSession, currentMysterySet, setCurrentMysterySet, startNewSession, isPlaying, stopAudio } = useApp();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('home');
  const [inspirationAIDate, setInspirationAIDate] = useState<Date | undefined>(undefined);

  const [hasSelectedLanguage, setHasSelectedLanguage] = useState(false);
  const [startWithContinuous, setStartWithContinuous] = useState(false);
  const [autoPlayCompletion, setAutoPlayCompletion] = useState(false);

  // Check if language has been selected before and cleanup contaminated history
  useEffect(() => {
    // Clean up any Sacred Prayer entries that were mistakenly saved to Rosary history
    cleanupPrayerHistory().then((cleanup) => {
      if (cleanup.removed > 0) {
        console.log(`Removed ${cleanup.removed} contaminated entries from Rosary history`);
      }
    });

    const savedSettings = localStorage.getItem('rosary_settings');
    if (savedSettings) {
      const { language: savedLanguage } = JSON.parse(savedSettings);
      if (savedLanguage) {
        setHasSelectedLanguage(true);
        setCurrentScreen('prayer-selection');
      }
    }
  }, []);

  // When language changes from selector, move to home
  useEffect(() => {
    if (!hasSelectedLanguage && language) {
      setHasSelectedLanguage(true);
      setCurrentScreen('prayer-selection');
    }
  }, [language, hasSelectedLanguage]);

  // Prayers in progress were reset or brought back: the prayer screens open again at what is stored now
  const progressVersion = useDataVersion(['progress']);
  useEffect(() => subscribeToData(['progress'], () => {
    setStartWithContinuous(false);
    // The audio of a reading is not part of the Rosary or Sacred Prayers
    if (isPlaying && !getBiblePlaying() && !getDailyReadingsPlaying()) stopAudio();
  }), [isPlaying, stopAudio]);

  // The mystery is given by the caller: one chosen a moment ago is not in `currentMysterySet` yet.
  const startMystery = (mysteryType: MysterySetType) => {
    // Check if today's rosary is already complete before starting
    const savedProgress = loadPrayerProgress(mysteryType);
    if (savedProgress && hasValidPrayerProgress(mysteryType)) {
      // Create temporary engine to check progress
      const engine = new PrayerFlowEngine(mysteryType, language);
      engine.jumpToStep(savedProgress.currentStepIndex);
      const progress = engine.getProgress();

      if (progress >= 99) {
        // Already complete - go directly to completion screen (no audio)
        setAutoPlayCompletion(false);
        setCurrentScreen('complete');
        return;
      }
    }

    // Not complete - proceed to prayer screen
    setStartWithContinuous(false);
    setCurrentScreen('prayer');
  };

  const handleStartPrayer = () => startMystery(currentMysterySet);

  const handleContinueUnfinished = (unfinished: UnfinishedRosary) => {
    stopAudio();
    clearSession();
    continueUnfinishedRosary(unfinished, language);
    setCurrentMysterySet(unfinished.mysteryType);
    startMystery(unfinished.mysteryType);
  };

  const handleStartTodaysRosary = (unfinished: UnfinishedRosary) => {
    stopAudio();
    declineUnfinishedRosary(unfinished);
    const todaysMystery = getTodaysMystery();
    startNewSession(todaysMystery);
    startMystery(todaysMystery);
  };

  const handleStartPrayerWithContinuous = () => {
    // Check if today's rosary is already complete before starting
    const savedProgress = loadPrayerProgress(currentMysterySet);
    if (savedProgress && hasValidPrayerProgress(currentMysterySet)) {
      // Create temporary engine to check progress
      const engine = new PrayerFlowEngine(currentMysterySet, language);
      engine.jumpToStep(savedProgress.currentStepIndex);
      const progress = engine.getProgress();

      if (progress >= 99) {
        // Already complete - go directly to completion screen WITH audio
        setAutoPlayCompletion(true);
        setCurrentScreen('complete');
        return;
      }
    }

    // Not complete - proceed to prayer screen with continuous mode
    setStartWithContinuous(true);
    // Save to localStorage so it persists across sessions
    localStorage.setItem('continuous_mode_active', 'true');
    setCurrentScreen('prayer');
  };

  const handleCompletePrayer = () => {
    completeSession();
    // Save today's date as completed for the "glow" logic
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    localStorage.setItem('rosary_last_completed', dateStr);

    // Don't clear prayer progress - keep it saved at completion step
    // so we can detect it's complete when user presses Pray again

    // Check if continuous mode was active (either in current session or from localStorage)
    const wasContinuousMode = startWithContinuous || localStorage.getItem('continuous_mode_active') === 'true';
    setAutoPlayCompletion(wasContinuousMode);

    // Clear the continuous mode flag now that prayer is complete
    localStorage.removeItem('continuous_mode_active');

    setCurrentScreen('complete');
  };

  const handleCompleteFromPrayersTab = () => {
    // Save prayer progress at final step so Mysteries tab shows completion
    const flowEngine = new PrayerFlowEngine(currentMysterySet, language);
    const totalSteps = flowEngine.getTotalSteps();

    savePrayerProgress({
      mysteryType: currentMysterySet,
      currentStepIndex: totalSteps - 1, // Last step
      language: language
    });

    // Then complete the session and navigate
    handleCompletePrayer();
  };

  const handleStartSacredWithContinuous = () => {
    // Check if today's sacred prayers are already complete before starting
    const savedProgress = loadPrayerProgress('sacred_prayers');
    if (savedProgress && hasValidPrayerProgress('sacred_prayers')) {
      const engine = new SacredPrayerFlowEngine(language);
      engine.jumpToStep(savedProgress.currentStepIndex);
      const progress = engine.getProgress();

      if (progress >= 99) {
        // Already complete - handle completion (just go to home or similar)
        handleCompleteSacredPrayers();
        return;
      }
    }

    // Not complete - proceed to prayer screen with continuous mode
    setStartWithContinuous(true);
    // Save to localStorage so it persists across sessions
    localStorage.setItem('continuous_mode_active', 'true');
    setCurrentScreen('sacred-prayers');
  };

  const handleBackToHome = () => {
    clearSession();
    localStorage.removeItem('continuous_mode_active'); // Clear continuous mode flag
    // After last night's Rosary, Home shows the one of today again
    if (isCarriedOver(currentMysterySet)) setCurrentMysterySet(getTodaysMystery());
    setCurrentScreen('home');
  };

  const handleRestart = handleBackToHome;

  const handleNavigateToMysteries = () => {
    setCurrentScreen('mysteries');
  };

  const handleNavigateToPrayers = () => {
    setCurrentScreen('prayers');
  };

  const handleNavigateToHome = () => {
    setCurrentScreen('home');
  };

  const handleNavigateToProgress = () => {
    setCurrentScreen('progress');
  };

  const handleSelectRosary = () => {
    setCurrentScreen('home');
  };

  const handleBackToSelection = () => {
    setCurrentScreen('prayer-selection');
  };

  const handleSelectSacredPrayers = () => {
    setStartWithContinuous(false);
    setCurrentScreen('sacred-prayers');
  };

  const handleCompleteSacredPrayers = () => {
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    localStorage.setItem('sacred_last_completed', dateStr);

    // Clear the continuous mode flag now that prayer is complete
    localStorage.removeItem('continuous_mode_active');

    setCurrentScreen('sacred-complete');
  };

  return (
    <div className="app-container">
      {currentScreen === 'language' && <LanguageSelector />}
      <Suspense fallback={<div className="loading-screen"><div className="loading-spinner"></div></div>}>
        {currentScreen === 'home' && (
          <HomeScreen
            onStartPrayer={handleStartPrayer}
            onStartPrayerWithContinuous={handleStartPrayerWithContinuous}
            onContinueUnfinished={handleContinueUnfinished}
            onStartTodays={handleStartTodaysRosary}
            onNavigateToMysteries={handleNavigateToMysteries}
            onNavigateToPrayers={handleNavigateToPrayers}
            onNavigateToProgress={handleNavigateToProgress}
            onNavigateToSelection={handleBackToSelection}
          />
        )}
        {currentScreen === 'mysteries' && (
          <MysteriesScreen
            onNavigateHome={handleNavigateToHome}
            onNavigateToPrayers={handleNavigateToPrayers}
            onStartPrayer={startMystery}
          />
        )}
        {currentScreen === 'prayers' && (
          <PrayersScreen
            onNavigateHome={handleNavigateToHome}
            onNavigateToMysteries={handleNavigateToMysteries}
            onStartPrayer={handleStartPrayer}
            onNavigateToCompletion={handleCompleteFromPrayersTab}
          />
        )}
        {currentScreen === 'progress' && (
          <ProgressScreen
            onNavigateHome={handleNavigateToHome}
            onNavigateToMysteries={handleNavigateToMysteries}
            onNavigateToPrayers={handleNavigateToPrayers}
            onStartPrayer={handleStartPrayer}
          />
        )}
        {currentScreen === 'prayer' && (
          <MysteryScreen
            key={progressVersion}
            onComplete={handleCompletePrayer}
            onBack={handleBackToHome}
            startWithContinuous={startWithContinuous}
          />
        )}
        {currentScreen === 'complete' && (
          <CompletionScreen onHome={handleBackToHome} onRestart={handleRestart} mysteryType={currentMysterySet} autoPlayAudio={autoPlayCompletion} />
        )}
        {currentScreen === 'prayer-selection' && (
          <PrayerSelectionScreen
            onSelectRosary={handleSelectRosary}
            onStartRosaryWithContinuous={handleStartPrayerWithContinuous}
            onSelectSacredPrayers={handleSelectSacredPrayers}
            onStartSacredWithContinuous={handleStartSacredWithContinuous}
            onSelectDailyReadings={() => setCurrentScreen('daily-readings')}
            onSelectBibleInYear={() => setCurrentScreen('bible-in-year')}
            onSelectInspirationAI={() => {
              setInspirationAIDate(undefined);
              setCurrentScreen('inspiration-ai');
            }}
          />
        )}
        {currentScreen === 'sacred-prayers' && (
          <SacredPrayersScreen
            key={progressVersion}
            onComplete={handleCompleteSacredPrayers}
            onBack={handleBackToSelection}
            startWithContinuous={startWithContinuous}
          />
        )}
        {currentScreen === 'daily-readings' && (
          <DailyReadingsScreen
            onBack={() => setCurrentScreen('prayer-selection')}
          />
        )}
        {currentScreen === 'bible-in-year' && (
          <BibleInYearScreen
            onBack={() => setCurrentScreen('prayer-selection')}
          />
        )}
        {currentScreen === 'sacred-complete' && (
          <SacredCompletionScreen onHome={handleBackToSelection} />
        )}
        {currentScreen === 'inspiration-ai' && (
          <InspirationAIScreen
            initialDate={inspirationAIDate}
            onBack={() => {
              setInspirationAIDate(undefined);
              setCurrentScreen('prayer-selection');
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

import { ToastProvider } from './context/ToastContext';
import { AIProvider } from './context/AIContext';

// ... (existing imports)

function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <AIProvider>
          <AppContent />
          <DebugPanel />
        </AIProvider>
      </ToastProvider>
    </AppProvider>
  );
}

export default App;
