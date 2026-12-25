import { useEffect, useLayoutEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import { useToast } from '../context/ToastContext';
import educationalDataEn from '../data/en-rosary-educational-content.json';
import educationalDataEs from '../data/es-rosary-educational-content.json';
import { litanyRows } from '../engine/rosaryScript';
import { useSpokenSentence } from '../hooks/useSpokenSentence';
import { useBackToClose } from '../navigation/useBack';
import type { Language, MysterySetType } from '../types';
import { isDebugMode } from '../utils/debugMode';
import { PrayerFlowEngine, type PrayerStep } from '../utils/prayerFlowEngine';
import { showInTheMiddle } from '../utils/scrolling';
import { getSentences } from '../utils/sentences';
import { CinematicMysteryView } from './CinematicMysteryView';
import { ClassicMysteryView } from './ClassicMysteryView';
import { HighlightErrorBoundary } from './HighlightErrorBoundary';
import { LearnMoreModal, type EducationalContent } from './LearnMoreModal';
import { SettingsModalV2 as SettingsModal } from './settings/SettingsModalV2';
import { MysteryHeader } from './shared/MysteryHeader';
import { MysteryNavigation } from './shared/MysteryNavigation';
import { ProgressBar } from './shared/ProgressBar';
import './MysteryScreen.css';
import './MysteryBottomNav.css';

const DebugOpacitySlider = lazy(() => import('./DebugOpacitySlider').then(({ DebugOpacitySlider }) => ({ default: DebugOpacitySlider })));

type DecadeInfo = ReturnType<PrayerFlowEngine['getCurrentDecadeInfo']>;

const MYSTERY_COLORS: Record<MysterySetType, string> = {
    joyful: '#3B5B8C',
    luminous: '#6E4A8D',
    sorrowful: '#8B2A3D',
    glorious: '#C5A059',
};

const MYSTERY_NAMES: Record<Language, Record<MysterySetType, string>> = {
    en: { joyful: 'Joyful Mysteries', luminous: 'Luminous Mysteries', sorrowful: 'Sorrowful Mysteries', glorious: 'Glorious Mysteries' },
    es: { joyful: 'Misterios Gozosos', luminous: 'Misterios Luminosos', sorrowful: 'Misterios Dolorosos', glorious: 'Misterios Gloriosos' },
};

const ORDINALS: Record<Language, string[]> = {
    en: ['First', 'Second', 'Third', 'Fourth', 'Fifth'],
    es: ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto'],
};

/** What the "learn more" window shows: this mystery, or the Rosary itself. */
function educationalContentFor(mysteryType: MysterySetType, decade: DecadeInfo, language: Language): EducationalContent | null {
    const data = language === 'es' ? educationalDataEs : educationalDataEn;
    if (!decade) return data.global_intro as EducationalContent;
    const mystery = data.mysteries.find((item) => item.mystery_name === MYSTERY_NAMES[language][mysteryType] && item.mystery_number === decade.number);
    return (mystery as EducationalContent | undefined) ?? null;
}

function decadeTitle(step: PrayerStep, decade: DecadeInfo, language: Language): string | undefined {
    if (step.type === 'decade_announcement') return step.title;
    if (!decade) return undefined;
    return `${ORDINALS[language][decade.number - 1]} ${language === 'es' ? 'Misterio' : 'Mystery'}: ${decade.title}`;
}

interface MysteryScreenProps {
    onComplete: () => void;
    onBack: () => void;
    startWithContinuous?: boolean;
}

/** Shows and controls the prayer session. The audio itself goes on when this screen is left. */
export function MysteryScreen({ onComplete, onBack, startWithContinuous = false }: MysteryScreenProps) {
    const { language, currentMysterySet, mysteryLayout, setMysteryLayout, announcement } = useApp();
    const { showToast } = useToast();
    const session = usePrayerSession();
    const { prayerId, stepIndex, status, phraseIndex, part, isRecorded, spoken } = useSessionState();
    const isReady = prayerId === currentMysterySet;
    const isPlaying = isReady && status === 'playing';
    const isFinished = isReady && status === 'complete';
    const isSpeaking = isPlaying && part === 'prayers';
    const phrase = session.phrase;

    const [showSettings, setShowSettings] = useState(false);
    useBackToClose(showSettings, () => setShowSettings(false));
    const [showLearnMore, setShowLearnMore] = useState(false);
    const [userWantsTextHidden, setUserWantsTextHidden] = useState(false);
    const showPrayerText = !userWantsTextHidden;
    const contentRef = useRef<HTMLDivElement>(null);

    // How dark the picture is while the text is hidden. Someone may have changed it with the slider that used to be here.
    const [debugBaseOpacity, setDebugBaseOpacity] = useState(() => {
        const saved = localStorage.getItem('debug_base_opacity');
        return saved ? parseFloat(saved) : 55;  // Default to 55% for text-hidden state
    });
    const [debugSecondaryOpacity, setDebugSecondaryOpacity] = useState(() => {
        const saved = localStorage.getItem('debug_secondary_opacity');
        return saved ? parseFloat(saved) : 0;  // Default to 0% for text-hidden state
    });

    // The prayer on screen, in the present language
    const flowEngine = useMemo(() => {
        const engine = new PrayerFlowEngine(currentMysterySet, language);
        engine.jumpToStep(stepIndex);
        return engine;
    }, [currentMysterySet, language, stepIndex]);
    const step = flowEngine.getCurrentStep();
    const decadeInfo = flowEngine.getCurrentDecadeInfo();
    const educationalContent = educationalContentFor(currentMysterySet, decadeInfo, language);

    // Before the first picture is drawn. A Rosary that is already being said here simply goes on.
    useLayoutEffect(() => session.open(currentMysterySet), [session, currentMysterySet]);

    // The completion screen comes next, and speaks itself
    useEffect(() => {
        session.leaveBlessingToScreen(true);
        return () => session.leaveBlessingToScreen(false);
    }, [session]);

    const onCompleteRef = useRef(onComplete);
    useEffect(() => { onCompleteRef.current = onComplete; });
    useEffect(() => { if (isFinished) onCompleteRef.current(); }, [isFinished]);

    // The voice of the phone stops when the phone is locked or another app is opened from here. A recording goes on.
    useEffect(() => {
        const pauseWhenHidden = () => { if (document.hidden && !session.getState().isRecorded) session.pause(); };
        document.addEventListener('visibilitychange', pauseWhenHidden);
        return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
    }, [session]);

    // Dynamically match nav width to cinematic image width
    useEffect(() => {
        if (mysteryLayout !== 'cinematic') return;

        const updateNavWidth = () => {
            const cinematicImage = document.querySelector('.cinematic-image') as HTMLImageElement;
            const bottomSection = document.querySelector('.bottom-section') as HTMLElement;

            if (cinematicImage && bottomSection && cinematicImage.complete) {
                const containerWidth = cinematicImage.offsetWidth;
                const containerHeight = cinematicImage.offsetHeight;
                const naturalWidth = cinematicImage.naturalWidth;
                const naturalHeight = cinematicImage.naturalHeight;

                if (naturalWidth > 0 && naturalHeight > 0) {
                    // Calculate actual rendered width with object-fit: contain
                    const imageRatio = naturalWidth / naturalHeight;
                    const containerRatio = containerWidth / containerHeight;

                    let actualWidth;
                    if (imageRatio > containerRatio) {
                        // Image is wider - width constrained
                        actualWidth = containerWidth;
                    } else {
                        // Image is taller - height constrained
                        actualWidth = containerHeight * imageRatio;
                    }

                    bottomSection.style.maxWidth = `${Math.round(actualWidth)}px`;
                }
            }
        };

        // Delay initial update to ensure image is rendered
        const timer = setTimeout(updateNavWidth, 100);
        window.addEventListener('resize', updateNavWidth);

        // Also update when image loads
        const cinematicImage = document.querySelector('.cinematic-image') as HTMLImageElement;
        if (cinematicImage) {
            cinematicImage.addEventListener('load', updateNavWidth);
        }

        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', updateNavWidth);
            if (cinematicImage) {
                cinematicImage.removeEventListener('load', updateNavWidth);
            }
        };
    }, [mysteryLayout, stepIndex, isReady]);

    // A new prayer is shown from its beginning
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        const timer = setTimeout(() => contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), 100);
        return () => clearTimeout(timer);
    }, [stepIndex]);

    // Dynamic scrolling in cinematic mode
    useEffect(() => {
        if (mysteryLayout === 'cinematic') {
            const checkOverflow = () => {
                const body = document.body;
                const html = document.documentElement;
                const hasOverflow = Math.max(
                    body.scrollHeight,
                    body.offsetHeight,
                    html.clientHeight,
                    html.scrollHeight,
                    html.offsetHeight
                ) > window.innerHeight;

                if (hasOverflow) {
                    document.body.style.overflowY = 'auto';
                } else {
                    document.body.style.overflowY = 'hidden';
                }
            };

            checkOverflow();
            const timer = setTimeout(checkOverflow, 500);
            return () => {
                clearTimeout(timer);
                document.body.style.overflowY = 'auto';
            };
        } else {
            document.body.style.overflowY = 'auto';
        }
    }, [stepIndex, mysteryLayout]);

    // ─── What is being said ────────────────────────────────────────────────

    const [userDisabledHighlighting, setUserDisabledHighlighting] = useState(() => {
        try {
            const saved = localStorage.getItem('rosary_highlight_preference');
            return saved ? JSON.parse(saved) : false;
        } catch {
            return false;
        }
    });
    const [highlightingEnabled, setHighlightingEnabled] = useState(() => !userDisabledHighlighting && (session.isPlaying || startWithContinuous));
    useEffect(() => {
        localStorage.setItem('rosary_highlight_preference', JSON.stringify(userDisabledHighlighting));
    }, [userDisabledHighlighting]);

    // An announced mystery is shown in parts, and each part is a text of its own
    const spokenPart = isSpeaking ? phrase?.part : undefined;
    const spokenText = spokenPart ? phrase?.text ?? '' : step.text;
    const spokenSentence = useSpokenSentence(isSpeaking, `${stepIndex}/${phraseIndex}`, spokenText, phrase, isRecorded, spoken);

    // The litany appears row by row while it is said. Someone who prays it without audio sees all of it.
    const [hasSpoken, setHasSpoken] = useState(session.isPlaying);
    useEffect(() => session.subscribe(() => { if (session.isPlaying) setHasSpoken(true); }), [session]);
    const spokenRow = isSpeaking ? phrase?.row ?? -1 : -1;
    const isPartlySaid = isSpeaking || (hasSpoken && phraseIndex > 0);
    const rowsToShow = isPartlySaid ? (phrase?.row ?? -1) + 1 : litanyRows(step).length;
    const revealedRows = Array.from({ length: rowsToShow }, (_, row) => row);
    // Only a recording tells exactly what is heard. With the voice of the phone the whole row is marked.
    const heardInLitany = spokenRow >= 0 && isRecorded && highlightingEnabled && phrase ? { voice: phrase.voice, part: spoken } : null;
    useEffect(() => {
        if (spokenRow < 0) return;
        const timer = setTimeout(() => {
            const row = document.querySelectorAll<HTMLElement>('.litany-row-new')[spokenRow];
            // The closing prayer is one long row
            const isLong = row?.offsetHeight > window.innerHeight / 3;
            showInTheMiddle((isLong && row.querySelector('.highlighted-sentence')) || row);
        }, 100);
        return () => clearTimeout(timer);
    }, [spokenRow, heardInLitany?.part?.from]);

    useEffect(() => {
        if (spokenSentence.first >= 0) showInTheMiddle(document.querySelector('.highlighted-sentence'));
    }, [spokenSentence.first, stepIndex, phraseIndex]);

    const renderTextWithHighlighting = (text: string, sentenceOffset: number = 0) => {
        if (!text) return text;
        if (!highlightingEnabled) return text;

        try {
            const sentences = getSentences(text);
            if (sentences && sentences.length > 0) {
                return sentences.map((sentence, idx) => (
                    <span key={idx} className={idx + sentenceOffset >= spokenSentence.first && idx + sentenceOffset <= spokenSentence.last ? "highlighted-sentence" : ""}>
                        {sentence}
                    </span>
                ));
            }
        } catch (error) {
            console.error('[Highlighting] Error splitting sentences:', error);
        }
        return text;
    };

    // ─── What the person does ──────────────────────────────────────────────

    const startAudio = () => {
        showToast(language === 'es' ? 'Modo continuo activado' : 'Continuous mode enabled', 'success');
        session.play();
    };

    const handleToggleAudio = () => {
        if (isPlaying) {
            session.pause();
            showToast(language === 'es' ? 'Audio detenido' : 'Audio stopped', 'info');
        } else {
            if (!userDisabledHighlighting) setHighlightingEnabled(true);
            startAudio();
        }
    };

    // Opened by a play button. An introduction that is still being said makes way for the first prayer.
    const startRef = useRef(startWithContinuous ? startAudio : null);
    useEffect(() => {
        startRef.current?.();
        startRef.current = null;
    }, []);

    // Fruit announcement during decades. The voice reads the setting again at every prayer.
    const [announceFruitDuringDecades, setAnnounceFruitDuringDecades] = useState(() => localStorage.getItem('announce_fruit_in_decades') === 'true');
    const handleAnnounceFruitToggle = (enabled: boolean) => {
        setAnnounceFruitDuringDecades(enabled);
        localStorage.setItem('announce_fruit_in_decades', enabled.toString());
        if (enabled) {
            showToast(
                language === 'es'
                    ? 'Fruto se anunciará durante las Ave Marías'
                    : 'Fruit will be announced during Hail Marys',
                'success'
            );
        } else {
            showToast(
                language === 'es'
                    ? 'Anuncios de fruto desactivados'
                    : 'Fruit announcements disabled',
                'info'
            );
        }
    };

    if (!isReady) return null;

    /** The prayer in the chosen layout. `renderText` adds the highlighting. */
    const renderPrayer = (renderText: typeof renderTextWithHighlighting) => mysteryLayout === 'cinematic' ? (
        <CinematicMysteryView
            currentStep={step}
            decadeInfo={decadeInfo}
            showPrayerText={showPrayerText}
            language={language}
            renderTextWithHighlighting={renderText}
            getSentences={getSentences}
            spokenIndex={spokenRow}
            revealedRows={revealedRows}
            announceFruitDuringDecades={announceFruitDuringDecades}
            onAnnounceFruitToggle={handleAnnounceFruitToggle}
            announcement={announcement}
            spokenPart={spokenPart ?? 'title'}
            heardInLitany={heardInLitany}
        />
    ) : (
        <div className="mystery-screen-content" ref={contentRef}>
            <ClassicMysteryView
                currentStep={step}
                decadeInfo={decadeInfo}
                userWantsTextHidden={userWantsTextHidden}
                language={language}
                renderTextWithHighlighting={renderText}
                getSentences={getSentences}
                spokenIndex={spokenRow}
                revealedRows={revealedRows}
                announceFruitDuringDecades={announceFruitDuringDecades}
                onAnnounceFruitToggle={handleAnnounceFruitToggle}
                announcement={announcement}
                spokenPart={spokenPart ?? 'title'}
                heardInLitany={heardInLitany}
            />
        </div>
    );

    return (
        <div className={`mystery-screen-container ${!showPrayerText ? 'prayer-text-hidden' : ''}`}>
            <MysteryHeader
                mysteryLayout={mysteryLayout}
                currentStepType={step.type}
                userWantsTextHidden={userWantsTextHidden}
                setUserWantsTextHidden={setUserWantsTextHidden}
                onAudioToggle={handleToggleAudio}
                isAudioPlaying={isPlaying}
                onSettingsClick={() => setShowSettings(true)}
                onLayoutToggle={() => {
                    const newLayout = mysteryLayout === 'classic' ? 'cinematic' : 'classic';
                    setMysteryLayout(newLayout);
                }}
                highlightingEnabled={highlightingEnabled}
                isPlaying={isPlaying}
                language={language}
                showToast={showToast}
                setUserDisabledHighlighting={setUserDisabledHighlighting}
                setHighlightingEnabled={setHighlightingEnabled}
                mysteryName={flowEngine.getMysteryName()}
                currentDecadeTitle={decadeTitle(step, decadeInfo, language)}
                progress={flowEngine.getProgress()}
            />

            <ProgressBar progress={flowEngine.getProgress()} color={MYSTERY_COLORS[currentMysterySet]} />

            <HighlightErrorBoundary fallback={renderPrayer((text) => text)}>
                {renderPrayer(renderTextWithHighlighting)}
            </HighlightErrorBoundary>

            <MysteryNavigation
                onHome={onBack}
                onPrevious={() => session.previous()}
                onNext={() => session.next()}
                onLearnMore={() => setShowLearnMore(true)}
                onToggleAudio={handleToggleAudio}
                isFirstStep={flowEngine.isFirstStep()}
                isLastStep={flowEngine.isLastStep()}
                hasEducationalContent={educationalContent !== null}
                isPlaying={isPlaying}
                language={language}
                mysteryType={currentMysterySet}
            />

            {/* Settings Modal */}
            <SettingsModal
                isOpen={showSettings}
                onClose={() => setShowSettings(false)}
                currentMysteryName={flowEngine.getMysteryName()}
            />

            {/* Learn More Modal */}
            <LearnMoreModal
                isOpen={showLearnMore}
                onClose={() => setShowLearnMore(false)}
                data={educationalContent}
                language={language}
            />

            {/* DEBUG: Opacity Sliders */}
            {isDebugMode && (
                <Suspense fallback={null}>
                    <DebugOpacitySlider
                        baseOpacity={debugBaseOpacity}
                        secondaryOpacity={debugSecondaryOpacity}
                        onBaseOpacityChange={setDebugBaseOpacity}
                        onSecondaryOpacityChange={setDebugSecondaryOpacity}
                        visible={mysteryLayout === 'cinematic' && userWantsTextHidden}
                    />
                </Suspense>
            )}

            {/* The picture's brightness while the text is hidden */}
            {
                mysteryLayout === 'cinematic' && userWantsTextHidden && (
                    <style>{`
                    .cinematic-container:has(.cinematic-content.text-hidden) .cinematic-overlay,
                    .cinematic-container:has(.cinematic-content.text-hidden) .cinematic-overlay-darker {
                        background: linear-gradient(to bottom, 
                            rgba(0, 0, 0, ${debugBaseOpacity / 100}) 0%, 
                            rgba(0, 0, 0, ${(debugBaseOpacity - 15) / 100}) 30%, 
                            rgba(0, 0, 0, ${(debugBaseOpacity - 35) / 100}) 60%, 
                            rgba(0, 0, 0, ${debugSecondaryOpacity / 100}) 90%) !important;
                    }
                `}</style>
                )
            }
        </div>
    );
}

export default MysteryScreen;
