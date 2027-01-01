/**
 * Checkpoint: Stable Web Speech API - December 2025
 * TTS: Web Speech API (browser-native, all platforms)
 */
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MiniPlayer } from './components/MiniPlayer';
import { silenceEveryone } from './audio/audioOwner';
import { useReadersInApp } from './audio/useReadersInApp';
import { PrayerSessionProvider } from './context/PrayerSessionProvider';
import { usePrayerSession, useSessionState } from './context/prayerSessionContext';
import { isSharedPlayer } from './engine/engineVersion';
import { finishAt, goBackTo, navigate, reloadAt } from './navigation/appHistory';
import { ScreenReady } from './navigation/ScreenReady';
import { FIRST_SCREEN, screenToOpen, type AppScreen } from './navigation/screens';
import { useAppNavigation } from './navigation/useAppNavigation';
import { useInUse } from './pwa/inUse';
import { useAppUpdate } from './pwa/useAppUpdate';
import { keepWeekOfBible } from './services/bibleWeek';
import { keepWeekOfReadings } from './services/massReadings';
import { recordRosaryCompletion, recordSacredCompletion } from './services/completions';
import { useLockedPhone } from './hooks/useLockedPhone';
import { useLockScreen } from './hooks/useLockScreen';
import { useMiniPlayer } from './hooks/useMiniPlayer';
import { stopEverythingPlaying } from './services/dataRefresh';
import { loadPrayerProgress, hasValidPrayerProgress } from './utils/storage';
import { subscribeToData, useDataVersion } from './data-safety/dataEvents';
import { PrayerFlowEngine } from './utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from './utils/SacredPrayerFlowEngine';
import { cleanupPrayerHistory } from './utils/cleanupHistory';
import { cleanOldReadingPositions } from './utils/dailyReadingsHistory';
import { getTodaysMystery } from './utils/mysterySelector';
import { continueUnfinishedRosary, declineUnfinishedRosary, isCarriedOver, type UnfinishedRosary } from './utils/unfinishedRosary';
import type { MysterySetType } from './types';
import type { OpenToday } from './hooks/useOpenToday';

// Lazy load screen components for code splitting
const HomeScreen = lazy(() => import('./components/HomeScreen'));
const MysteriesScreen = lazy(() => import('./components/MysteriesScreen'));
// Each on its own: with both in one lazy(), the build loads the styles of only one of them
const PrayerScreen = lazy(() => import('./components/MysteryScreen'));
const OldPrayerScreen = lazy(() => import('./legacy/MysteryScreenV1'));
const MysteryScreen = isSharedPlayer ? PrayerScreen : OldPrayerScreen;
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

/** Here the small player bar controls the voice. The prayer, the Rosary home and the first screen have their own buttons for it. */
const SCREENS_WITH_BAR: readonly AppScreen[] = ['mysteries', 'prayers', 'progress'];
const SCREENS_WITH_VOICE: readonly AppScreen[] = ['prayer', 'home', FIRST_SCREEN, ...SCREENS_WITH_BAR];

function AppContent() {
  const { language, clearSession, completeSession, currentMysterySet, setCurrentMysterySet, startNewSession, stopAudio } = useApp();
  const session = usePrayerSession();
  const isPraying = useSessionState().status === 'playing';
  const [inspirationAIDate, setInspirationAIDate] = useState<Date | undefined>(undefined);
  const [keepsReadingBible, setKeepsReadingBible] = useState(false);

  const [startWithContinuous, setStartWithContinuous] = useState(false);
  const [autoPlayCompletion, setAutoPlayCompletion] = useState(false);

  const isSayingLastNights = useRef(false);

  /** What leaving the Rosary always does, however it is left. */
  const leaveRosary = () => {
    clearSession();
    localStorage.removeItem('continuous_mode_active'); // Clear continuous mode flag
    // After last night's Rosary, Home shows the one of today again. While it is still being said, Home shows that one.
    if (!isCarriedOver(currentMysterySet)) return;
    if (session.isPlaying) isSayingLastNights.current = true;
    else setCurrentMysterySet(getTodaysMystery());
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
  const currentScreen = useAppNavigation(navigationRules);

  // The voice goes on where it can be stopped. Anywhere else it waits at its place.
  useEffect(() => {
    if (!SCREENS_WITH_VOICE.includes(currentScreen)) session.pause();
    if (currentScreen === 'prayer') isSayingLastNights.current = false;
  }, [currentScreen, session]);
  const isBarHere = SCREENS_WITH_BAR.includes(currentScreen);
  const miniPlayer = useMiniPlayer(isBarHere, currentMysterySet);
  // Paused in the bar, last night's Rosary can still go on there
  const canGoOn = isPraying || miniPlayer.isShown;
  useEffect(() => {
    if (canGoOn || !isSayingLastNights.current) return;
    isSayingLastNights.current = false;
    setCurrentMysterySet(getTodaysMystery());
  }, [canGoOn, setCurrentMysterySet]);
  // Other mysteries were chosen: those before are not said any longer
  useEffect(() => {
    if (session.getState().prayerId !== currentMysterySet) session.pause();
  }, [currentMysterySet, session]);

  const isReadingOnLockScreen = useReadersInApp();
  useLockScreen(SCREENS_WITH_VOICE.includes(currentScreen) && !isReadingOnLockScreen);
  useLockedPhone(currentScreen === 'prayer' || isBarHere);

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
    cleanOldReadingPositions();
  }, []);

  // Not at once: the first screen comes first
  useEffect(() => {
    const timer = setTimeout(() => void keepWeekOfBible(language).then(() => keepWeekOfReadings(language)), 5_000);
    return () => clearTimeout(timer);
  }, [language]);

  // Prayers in progress were reset or brought back: the prayer screens open again at what is stored now
  const progressVersion = useDataVersion(['progress']);
  useEffect(() => subscribeToData(['progress'], () => {
    setStartWithContinuous(false);
    // The audio of a reading is not part of the Rosary or Sacred Prayers
    stopAudio('app');
    stopAudio('sacred');
  }), [stopAudio]);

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
        // Already complete - go directly to completion screen (no audio).
        // Older versions did not record a Rosary finished by quick play: it is recorded now.
        recordRosaryCompletion(mysteryType);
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
    silenceEveryone();
    clearSession();
    continueUnfinishedRosary(unfinished, language);
    setCurrentMysterySet(unfinished.mysteryType);
    startMystery(unfinished.mysteryType);
  };

  const handleStartTodaysRosary = (unfinished: UnfinishedRosary) => {
    silenceEveryone();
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

  /** From the pages with the bar. When the voice prays, it goes on in the prayer. */
  const handleGoOnPraying = () => (session.isPlaying ? handleStartPrayerWithContinuous() : handleStartPrayer());

  /** The Rosary has been recorded already, when its last prayer ended. */
  const handleCompletePrayer = () => {
    completeSession();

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
    recordRosaryCompletion(currentMysterySet);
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

  const handleOpenBible = () => {
    setKeepsReadingBible(false);
    navigate('bible-in-year');
  };

  const handleSeeJourney = () => {
    handleBackToHome();
    navigate('progress');
  };

  /** To what is still open today. Back then leads to the first screen, as when it was opened there. */
  const handleGoOnFromRosary = (next: OpenToday['what']) => {
    leaveRosary();
    goBackTo(FIRST_SCREEN);
    if (next === 'bible') handleOpenBible();
    else if (next === 'readings') navigate('daily-readings');
    else handleSelectSacredPrayers();
  };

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
    recordSacredCompletion();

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
            onStartPrayer={(mysteryType) => (mysteryType === currentMysterySet ? handleGoOnPraying() : startMystery(mysteryType))}
          />
        )}
        {currentScreen === 'prayers' && (
          <PrayersScreen
            onNavigateHome={handleNavigateToHome}
            onNavigateToMysteries={handleNavigateToMysteries}
            onStartPrayer={handleGoOnPraying}
            onNavigateToCompletion={handleCompleteFromPrayersTab}
          />
        )}
        {currentScreen === 'progress' && (
          <ProgressScreen
            onNavigateHome={handleNavigateToHome}
            onNavigateToMysteries={handleNavigateToMysteries}
            onNavigateToPrayers={handleNavigateToPrayers}
            onStartPrayer={handleGoOnPraying}
            onReadBible={handleOpenBible}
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
          <CompletionScreen
            onHome={handleBackToHome}
            onJourney={handleSeeJourney}
            onNext={handleGoOnFromRosary}
            mysteryType={currentMysterySet}
            autoPlayAudio={autoPlayCompletion}
          />
        )}
        {currentScreen === 'prayer-selection' && (
          <PrayerSelectionScreen
            onUpdate={isUpdateReady ? update : undefined}
            onSelectRosary={handleSelectRosary}
            onStartRosaryWithContinuous={handleStartPrayerWithContinuous}
            onSelectSacredPrayers={handleSelectSacredPrayers}
            onStartSacredWithContinuous={handleStartSacredWithContinuous}
            onSelectDailyReadings={() => navigate('daily-readings')}
            onSelectBibleInYear={handleOpenBible}
            onKeepReadingBible={() => {
              setKeepsReadingBible(true);
              navigate('bible-in-year');
            }}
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
            keepsReading={keepsReadingBible}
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
      <MiniPlayer isHere={isBarHere} isShown={miniPlayer.isShown} onOpen={handleGoOnPraying} onClose={miniPlayer.close} />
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
            <PrayerSessionProvider>
              <AppContent />
            </PrayerSessionProvider>
            {isDebugMode && <Suspense fallback={null}><DebugPanel /></Suspense>}
          </AIProvider>
        </ToastProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
