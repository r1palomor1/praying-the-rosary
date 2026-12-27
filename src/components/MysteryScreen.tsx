import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import { useToast } from '../context/ToastContext';
import educationalDataEn from '../data/en-rosary-educational-content.json';
import educationalDataEs from '../data/es-rosary-educational-content.json';
import { placeInRosary } from '../data/mysteryNames';
import { litanyRows } from '../engine/rosaryScript';
import { usePrayerGestures } from '../hooks/usePrayerGestures';
import { useSpokenSentence } from '../hooks/useSpokenSentence';
import { useIntentions } from '../services/intentions';
import type { Language, MysterySetType } from '../types';
import { vibrateFor } from '../utils/haptics';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { showInTheMiddle } from '../utils/scrolling';
import { getSentences } from '../utils/sentences';
import { CinematicMysteryView } from './CinematicMysteryView';
import { ClassicMysteryView } from './ClassicMysteryView';
import { HighlightErrorBoundary } from './HighlightErrorBoundary';
import { IntentionList } from './IntentionList';
import { IntentionsSheet } from './IntentionsSheet';
import { MysteryInterlude } from './MysteryInterlude';
import { LearnMoreModal, type EducationalContent } from './LearnMoreModal';
import { PrayerOptionsSheet } from './PrayerOptionsSheet';
import { SettingsModalV2 as SettingsModal } from './settings/SettingsModalV2';
import { MysteryNavigation } from './shared/MysteryNavigation';
import { PrayerHeader } from './shared/PrayerHeader';
import './MysteryScreen.css';
import './MysteryBottomNav.css';

type DecadeInfo = ReturnType<PrayerFlowEngine['getCurrentDecadeInfo']>;

const MYSTERY_NAMES: Record<Language, Record<MysterySetType, string>> = {
    en: { joyful: 'Joyful Mysteries', luminous: 'Luminous Mysteries', sorrowful: 'Sorrowful Mysteries', glorious: 'Glorious Mysteries' },
    es: { joyful: 'Misterios Gozosos', luminous: 'Misterios Luminosos', sorrowful: 'Misterios Dolorosos', glorious: 'Misterios Gloriosos' },
};

/** What the "learn more" window shows: this mystery, or the Rosary itself. */
function educationalContentFor(mysteryType: MysterySetType, decade: DecadeInfo, language: Language): EducationalContent | null {
    const data = language === 'es' ? educationalDataEs : educationalDataEn;
    if (!decade) return data.global_intro as EducationalContent;
    const mystery = data.mysteries.find((item) => item.mystery_name === MYSTERY_NAMES[language][mysteryType] && item.mystery_number === decade.number);
    return (mystery as EducationalContent | undefined) ?? null;
}

interface MysteryScreenProps {
    onComplete: () => void;
    onBack: () => void;
    startWithContinuous?: boolean;
}

/** Shows and controls the prayer session. The audio itself goes on when this screen is left. */
export function MysteryScreen({ onComplete, onBack, startWithContinuous = false }: MysteryScreenProps) {
    const { language, currentMysterySet, mysteryLayout, announcement, beadVibration, meditationSilence } = useApp();
    const { showToast } = useToast();
    const session = usePrayerSession();
    const { prayerId, stepIndex, status, phraseIndex, part, isRecorded, spoken, silence } = useSessionState();
    const isReady = prayerId === currentMysterySet;
    const isPlaying = isReady && status === 'playing';
    const isFinished = isReady && status === 'complete';
    const isSpeaking = isPlaying && part === 'prayers';
    const phrase = session.phrase;

    const [shownWindow, setShownWindow] = useState<'options' | 'settings' | 'intentions' | 'learn-more' | null>(null);
    const closeWindow = () => setShownWindow(null);
    const [userWantsTextHidden, setUserWantsTextHidden] = useState(false);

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

    // A new prayer is shown from its beginning
    useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [stepIndex]);

    // ─── What is being said ────────────────────────────────────────────────

    const [userDisabledHighlighting, setUserDisabledHighlighting] = useState(() => {
        try {
            const saved = localStorage.getItem('rosary_highlight_preference');
            return saved ? JSON.parse(saved) : false;
        } catch {
            return false;
        }
    });
    useEffect(() => {
        localStorage.setItem('rosary_highlight_preference', JSON.stringify(userDisabledHighlighting));
    }, [userDisabledHighlighting]);

    // An announced mystery is shown in parts, and each part is a text of its own
    const spokenPart = isSpeaking ? phrase?.part : undefined;
    const spokenText = spokenPart ? phrase?.text ?? '' : step.text;
    const spokenSentence = useSpokenSentence(isSpeaking, `${stepIndex}/${phraseIndex}`, spokenText, phrase, isRecorded, spoken);

    // Until something was said, the text is shown plain
    const [hasSpoken, setHasSpoken] = useState(session.isPlaying);
    useEffect(() => session.subscribe(() => { if (session.isPlaying) setHasSpoken(true); }), [session]);
    const highlightingEnabled = hasSpoken && !userDisabledHighlighting;

    // The litany appears row by row while it is said. Someone who prays it without audio sees all of it.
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

    const active = useIntentions().filter(({ state }) => state === 'active');
    const spokenIntention = isSpeaking && phrase?.isPrivate ? phrase.id : undefined;
    useEffect(() => {
        if (spokenIntention) showInTheMiddle(document.querySelector('.intention-list .is-spoken'));
    }, [spokenIntention]);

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
            startAudio();
        }
    };

    // The text of the Litany is always shown, so a tap there may only be meant for scrolling
    const canHideText = step.type !== 'litany_of_loreto';
    const [area, setArea] = useState<HTMLElement | null>(null);
    usePrayerGestures(area, {
        canGo: (direction) => direction === 1 || stepIndex > 0,
        onGo: (direction) => session.goTo(stepIndex + direction),
        // While the voice prays, a tap only brings the header back
        onTap: userWantsTextHidden && canHideText && !isPlaying ? () => session.next() : undefined,
    });

    // Each new prayer can be felt. Not the one with which this screen opens.
    const feltStep = useRef<number | null>(null);
    useEffect(() => {
        if (!isReady) return;
        const isNew = feltStep.current !== null && feltStep.current !== stepIndex;
        feltStep.current = stepIndex;
        if (isNew && beadVibration) vibrateFor(step.type);
    }, [isReady, stepIndex, step.type, beadVibration]);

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

    const progress = flowEngine.getProgress();
    const place = placeInRosary(currentMysterySet, stepIndex, decadeInfo?.number, language);

    // While a mystery is announced it fills the screen
    const isAnnounced = isSpeaking && step.type === 'decade_announcement' && decadeInfo !== null;

    // Those of this decade when it begins, and all of them at the prayer of intentions. Without any, nothing is added.
    const isPrayerOfIntentions = step.type === 'intention_placeholder';
    const isDecadeBeginning = step.type === 'decade_announcement';
    const intentions = active.filter(({ decade }) => isPrayerOfIntentions || (isDecadeBeginning && decade === decadeInfo?.number));
    const intentionList = intentions.length > 0 && (
        <IntentionList
            intentions={intentions}
            language={language}
            spokenId={highlightingEnabled ? intentions.find(({ id }) => spokenIntention === `intention-${id}`)?.id : undefined}
            onEdit={isPrayerOfIntentions ? () => setShownWindow('intentions') : undefined}
        />
    );

    /** The prayer in the chosen layout. `renderText` adds the highlighting. */
    const renderPrayer = (renderText: typeof renderTextWithHighlighting) => {
        const prayer = {
            currentStep: step,
            decadeInfo,
            language,
            renderTextWithHighlighting: isAnnounced ? (text: string) => text : renderText,
            getSentences,
            spokenIndex: spokenRow,
            revealedRows,
            announceFruitDuringDecades,
            onAnnounceFruitToggle: handleAnnounceFruitToggle,
            announcement,
            spokenPart: spokenPart ?? 'title' as const,
            heardInLitany,
            intentions: intentionList,
            goTo: { mysteryType: currentMysterySet, stepIndex, onGoTo: (to: number) => session.goTo(to) },
            isMoving: isPlaying,
            isCovered: isAnnounced,
        };
        const layout = mysteryLayout === 'cinematic'
            ? <CinematicMysteryView {...prayer} showPrayerText={!userWantsTextHidden} />
            : <div className="mystery-screen-content"><ClassicMysteryView {...prayer} userWantsTextHidden={userWantsTextHidden} /></div>;
        return (
            <>
                {layout}
                <MysteryInterlude
                    mysteryType={currentMysterySet}
                    language={language}
                    announcement={announcement}
                    mystery={isAnnounced ? { decade: decadeInfo, reflection: step.text, intentions: intentionList } : null}
                    spokenPart={spokenPart}
                    renderText={renderText}
                    silence={silence}
                    willBeSilent={meditationSilence > 0 || silence !== null}
                    onSkip={() => session.skipSilence()}
                />
            </>
        );
    };

    return (
        <div className={`mystery-screen-container has-prayer-header is-${mysteryLayout} ${isAnnounced ? 'has-interlude' : ''}`} data-accent={currentMysterySet} ref={setArea}>
            <PrayerHeader
                title={decadeInfo?.title ?? flowEngine.getMysteryName()}
                place={place}
                progress={progress}
                language={language}
                mayRest={isPlaying && shownWindow === null}
                onBack={onBack}
                onOptions={() => setShownWindow('options')}
            />

            <HighlightErrorBoundary fallback={renderPrayer((text) => text)}>
                {renderPrayer(renderTextWithHighlighting)}
            </HighlightErrorBoundary>

            <MysteryNavigation
                onHome={onBack}
                onPrevious={() => session.previous()}
                onNext={() => session.next()}
                onLearnMore={() => setShownWindow('learn-more')}
                onToggleAudio={handleToggleAudio}
                isFirstStep={flowEngine.isFirstStep()}
                isLastStep={flowEngine.isLastStep()}
                hasEducationalContent={educationalContent !== null}
                isPlaying={isPlaying}
                language={language}
                mysteryType={currentMysterySet}
            />

            {shownWindow === 'options' && (
                <PrayerOptionsSheet
                    isPlaying={isPlaying}
                    onToggleAudio={handleToggleAudio}
                    isTextShown={canHideText ? !userWantsTextHidden : undefined}
                    onTextShownChange={(isShown) => setUserWantsTextHidden(!isShown)}
                    isHighlighting={!userDisabledHighlighting}
                    onHighlightingChange={(isOn) => setUserDisabledHighlighting(!isOn)}
                    onIntentions={() => setShownWindow('intentions')}
                    onAllSettings={() => setShownWindow('settings')}
                    onClose={closeWindow}
                />
            )}
            {shownWindow === 'intentions' && <IntentionsSheet onClose={closeWindow} />}
            <SettingsModal isOpen={shownWindow === 'settings'} onClose={closeWindow} />
            <LearnMoreModal isOpen={shownWindow === 'learn-more'} onClose={closeWindow} data={educationalContent} language={language} />
        </div>
    );
}

export default MysteryScreen;
