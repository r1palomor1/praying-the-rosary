/**
 * Checkpoint: Stable Web Speech API - December 2025
 * TTS: Web Speech API (browser-native, all platforms)
 */
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageSelector } from './components/LanguageSelector';
import { finishAt, goBackTo, navigate, reloadAt } from './navigation/appHistory';
import { ScreenReady } from './navigation/ScreenReady';
import { FIRST_SCREEN, screenToOpen, type AppScreen } from './navigation/screens';
import { useAppNavigation } from './navigation/useAppNavigation';
import { useInUse } from './pwa/inUse';
import { useAppUpdate } from './pwa/useAppUpdate';
import { stopEverythingPlaying } from './services/dataRefresh';
import { loadPrayerProgress, hasValidPrayerProgress, savePrayerProgress } from './utils/storage';
import { subscribeToData, useDataVersion } from './data-safety/dataEvents';
import { getBiblePlaying } from './hooks/useBiblePlayback';
import { getDailyReadingsPlaying } from './hooks/useDailyReadingsPlayback';
import { PrayerFlowEngine } from './utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from './utils/SacredPrayerFlowEngine';
import { cleanupPrayerHistory } from './utils/cleanupHistory';
import { savePrayerCompletion } from './utils/prayerHistory';
import { saveSacredCompletion } from './utils/sacredHistory';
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
import { isDebugMode } from './utils/debugMode';
const DebugPanel = lazy(() => import('./components/DebugPanel').then(({ DebugPanel }) => ({ default: DebugPanel })));

import './styles/index.css';

function AppContent() {
  const { language, isLanguageChosen, clearSession, completeSession, currentMysterySet, setCurrentMysterySet, startNewSession, isPlaying, stopAudio } = useApp();
  const [inspirationAIDate, setInspirationAIDate] = useState<Date | undefined>(undefined);

  const [startWithContinuous, setStartWithContinuous] = useState(false);
  const [autoPlayCompletion, setAutoPlayCompletion] = useState(false);

  /** What leaving the Rosary always does, however it is left. */
  const leaveRosary = () => {
    clearSession();
    localStorage.removeItem('continuous_mode_active'); // Clear continuous mode flag
    // After last night's Rosary, Home shows the one of today again
    if (isCarriedOver(currentMysterySet)) setCurrentMysterySet(getTodaysMystery());
  };

  // The browser's Back and Forward do the same as the buttons on the screen they leave
  const leaveByHistory = (screen: AppScreen) => {
    if (screen === 'prayer' || screen === 'complete') leaveRosary();
    setStartWithContinuous(false);
    setInspirationAIDate(undefined);
  };
  const leaveByHistoryRef = useRef(leaveByHistory);
  useEffect(() => { leaveByHistoryRef.current = leaveByHistory; });
  const navigationRules = useMemo(() => ({
    screenToOpen: (asked: AppScreen) => screenToOpen(asked, currentMysterySet),
    onLeave: (screen: AppScreen) => leaveByHistoryRef.current(screen),
  }), [currentMysterySet]);
  const currentScreen = useAppNavigation(navigationRules, !isLanguageChosen);

  // Everything but the first screen counts as praying or reading: no update may interrupt it
  useInUse(currentScreen !== FIRST_SCREEN);
  const { isUpdateReady, update } = useAppUpdate();

  // The first screen is simply there; only a change of screen moves the focus
  const [firstScreen] = useState(currentScreen);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && currentScreen !== firstScreen) setHasChanged(true);

  // Clean up any Sacred Prayer entries that were mistakenly saved to Rosary history
  useEffect(() => {
    cleanupPrayerHistory().then((cleanup) => {
      if (cleanup.removed > 0) {
        console.log(`Removed ${cleanup.removed} contaminated entries from Rosary history`);
      }
    });
  }, []);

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
        finishAt('complete', 'home');
        return;
      }
    }

    // Not complete - proceed to prayer screen
    setStartWithContinuous(false);
    navigate('prayer');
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
        finishAt('complete', 'home');
        return;
      }
    }

    // Not complete - proceed to prayer screen with continuous mode
    setStartWithContinuous(true);
    // Save to localStorage so it persists across sessions
    localStorage.setItem('continuous_mode_active', 'true');
    navigate('prayer');
  };

  const handleCompletePrayer = () => {
    // The completion screen does this too. But someone may go back before it is there, or it may fail.
    savePrayerCompletion(currentMysterySet);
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

    finishAt('complete', 'home');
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
    navigate('sacred-prayers');
  };

  const handleBackToHome = () => {
    leaveRosary();
    goBackTo('home');
  };

  const handleRestart = handleBackToHome;

  const handleNavigateToMysteries = () => {
    navigate('mysteries');
  };

  const handleNavigateToPrayers = () => {
    navigate('prayers');
  };

  const handleNavigateToHome = () => {
    goBackTo('home');
  };

  const handleNavigateToProgress = () => {
    navigate('progress');
  };

  const handleSelectRosary = () => {
    navigate('home');
  };

  const handleBackToSelection = () => {
    goBackTo('prayer-selection');
  };

  const handleSelectSacredPrayers = () => {
    setStartWithContinuous(false);
    navigate('sacred-prayers');
  };

  const handleCompleteSacredPrayers = () => {
    saveSacredCompletion();
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    localStorage.setItem('sacred_last_completed', dateStr);

    // Clear the continuous mode flag now that prayer is complete
    localStorage.removeItem('continuous_mode_active');

    finishAt('sacred-complete', 'prayer-selection');
  };

  // The Rosary's own first page may be what failed. Then its prayers open at once.
  const handlePrayAfterError = () => {
    if (currentScreen === 'home') handleStartPrayer();
    else if (currentScreen === 'prayer') handleBackToHome();
    else goBackTo('home');
  };

  return (
    <div className="app-container">
      <ErrorBoundary key={currentScreen} onGoHome={handleBackToSelection} onPrayRosary={handlePrayAfterError} onFailure={stopEverythingPlaying}>
      <Suspense fallback={<div className="loading-screen"><div className="loading-spinner"></div></div>}>
        {currentScreen === 'language' && <LanguageSelector />}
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
            onUpdate={isUpdateReady ? update : undefined}
            onSelectRosary={handleSelectRosary}
            onStartRosaryWithContinuous={handleStartPrayerWithContinuous}
            onSelectSacredPrayers={handleSelectSacredPrayers}
            onStartSacredWithContinuous={handleStartSacredWithContinuous}
            onSelectDailyReadings={() => navigate('daily-readings')}
            onSelectBibleInYear={() => navigate('bible-in-year')}
            onSelectInspirationAI={() => {
              setInspirationAIDate(undefined);
              navigate('inspiration-ai');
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
            onBack={handleBackToSelection}
          />
        )}
        {currentScreen === 'bible-in-year' && (
          <BibleInYearScreen
            onBack={handleBackToSelection}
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
              handleBackToSelection();
            }}
          />
        )}
        <ScreenReady moveFocus={hasChanged} />
      </Suspense>
      </ErrorBoundary>
    </div>
  );
}

import { ToastProvider } from './context/ToastContext';
import { AIProvider } from './context/AIContext';

// ... (existing imports)

function App() {
  return (
    // Outside everything else, because everything else may be what failed. It can only load the app again.
    <ErrorBoundary onGoHome={() => reloadAt('prayer-selection')} onPrayRosary={() => reloadAt('home')}>
      <AppProvider>
        <ToastProvider>
          <AIProvider>
            <AppContent />
            {isDebugMode && <Suspense fallback={null}><DebugPanel /></Suspense>}
          </AIProvider>
        </ToastProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
