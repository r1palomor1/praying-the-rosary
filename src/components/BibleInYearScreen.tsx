import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle, Info, Settings, Sparkles } from 'lucide-react';
import { prepareReadingVoice } from '../audio/audioOwner';
import { pauseBible, playBible, resumeBible } from '../bible/biblePlayer';
import { BIBLE_WORDS } from '../bible/bibleScript';
import { wordsOf, wordsToRead } from '../bible/dayView';
import { minutesFor } from '../bible/readingTime';
import { useBiblePlayer } from '../bible/useBiblePlayer';
import { useAI } from '../context/AIContext';
import { useApp } from '../context/AppContext';
import { useBibleProgress } from '../hooks/useBibleProgress';
import { PLAN_DAYS } from '../utils/biblePlanDay';
import { citationsOf, dayOfPlan, type BiblePlanId } from '../utils/biblePlans';
import { chaptersOf, isWhole, loadBibleDay, loadBibleReading, nameOfReading, progressOfDay, type BibleReading } from '../utils/bibleReadings';
import { AIModal } from './AIModal';
import { AITopicSelectionModal } from './AITopicSelectionModal';
import { BibleBar } from './bible/BibleBar';
import { BibleReader } from './bible/BibleReader';
import { topicsOf } from './bible/bibleTopics';
import { CatchUpSheet } from './bible/CatchUpSheet';
import { DayHeader, type Listening } from './bible/DayHeader';
import { ReadingCard } from './bible/ReadingCard';
import { BibleProgressModal } from './BibleProgressModal';
import { BibleYearCelebration } from './BibleYearCelebration';
import { SettingsModalV2 as SettingsModal } from './settings/SettingsModalV2';
import { MarkByHand } from './shared/MarkByHand';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';
import { IconButton } from './ui/IconButton';
import { ScreenHeader } from './ui/ScreenHeader';
import { Skeleton } from './ui/Skeleton';
import './BibleInYearScreen.css';

const NO_READINGS: BibleReading[] = [];

const WORDS = {
    en: {
        title: 'Bible in a Year', back: 'Back', settings: 'Settings', ask: 'Ask AI Companion', loading: 'Loading...',
        waiting: (days: number) => (days === 1 ? 'One day is waiting for you.' : `${days} days are waiting for you.`), catchUp: 'Catch up',
        mark: 'Mark as Complete', done: 'Completed', amen: 'Amen', onTo: 'On to day', tomorrow: 'Next, day',
        source: 'Source: World English Bible, eBible.org', details: 'Show source details',
        sourceDetails: 'World English Bible, Catholic edition. It is in the public domain. It is not the translation that is read at Mass.',
    },
    es: {
        title: 'Biblia en un Año', back: 'Volver', settings: 'Configuración', ask: 'Preguntar al Compañero IA', loading: 'Cargando...',
        waiting: (days: number) => (days === 1 ? 'Un día te está esperando.' : `${days} días te están esperando.`), catchUp: 'Ponerse al día',
        mark: 'Marcar como Completado', done: 'Completado', amen: 'Amén', onTo: 'Seguir con el día', tomorrow: 'Después, día',
        source: 'Fuente: Santa Biblia libre, eBible.org', details: 'Ver la fuente',
        sourceDetails: 'Santa Biblia libre Latinoamericano. Es de dominio público. Su editor la considera un borrador en revisión. No es la traducción que se lee en la Misa.',
    },
};

/** Settings, the calendar, or another window that is open. */
type OpenWindow = 'settings' | 'calendar' | 'catch-up' | 'topics' | 'mark' | null;

interface Props {
    onBack: () => void;
    /** The year is finished, and "Keep reading" was already tapped on Home. */
    keepsReading?: boolean;
}

/** One day of the plan: what is read, and how far it is. A chapter opens in the reader. */
export default function BibleInYearScreen({ onBack, keepsReading = false }: Props) {
    const { language, speechRate } = useApp();
    const { aiEnabled } = useAI();
    const t = WORDS[language];
    useEffect(prepareReadingVoice, []);

    const progress = useBibleProgress();
    const { plan, planDay, bibleStartDate, fromDay, missedDays, openDays, isYearComplete, completedChapters, isDayComplete, isChapterComplete, isDayStarted, markDayComplete, markChapterComplete, completeDayIfRead, getChapterChunkProgress } = progress;
    const voice = useBiblePlayer();

    const [day, setDay] = useState(planDay);
    const [isCelebrationClosed, setIsCelebrationClosed] = useState(keepsReading);
    const [openWindow, setOpenWindow] = useState<OpenWindow>(null);
    const closeWindow = () => setOpenWindow(null);
    /** The chapter that is open in the reader. */
    const [reader, setReader] = useState<{ title: string; follows: boolean } | null>(null);
    const [aiTopic, setAiTopic] = useState<{ name: string; tab: 'chat' | 'saved' } | null>(null);
    const [showSource, setShowSource] = useState(false);

    // Another start date, another plan, or a choice in "Catch up" asks for another day. Nothing else moves the page.
    const journey = `${bibleStartDate}|${plan}|${fromDay}`;
    const [shownJourney, setShownJourney] = useState(journey);
    if (shownJourney !== journey) {
        setShownJourney(journey);
        setDay(planDay);
    }

    // ─── The texts ─────────────────────────────────────────────────────────

    const dayData = dayOfPlan(plan, day);
    // Kept with the day and the plan they belong to: an answer that comes late must not stand under another day
    const [loaded, setLoaded] = useState<{ plan: BiblePlanId; day: number; language: string; readings: BibleReading[] } | null>(null);
    const isLoaded = loaded?.plan === plan && loaded.day === day && loaded.language === language;
    const readings = isLoaded ? loaded.readings : NO_READINGS;
    const [reloading, setReloading] = useState<string | null>(null);
    useEffect(() => {
        let isCurrent = true;
        void loadBibleDay(dayOfPlan(plan, day), language, BIBLE_WORDS[language]).then((readings) => {
            if (isCurrent) setLoaded({ plan, day, language, readings });
        });
        return () => { isCurrent = false; };
    }, [day, language, plan]);

    /** Asks once more for one reading. The others stay as they are. */
    const loadAgain = async (reading: BibleReading) => {
        setReloading(reading.citation);
        const again = await loadBibleReading(reading, language);
        setReloading(null);
        setLoaded((now) => now && now.plan === plan && now.day === day && now.language === language
            ? { ...now, readings: now.readings.map((one) => (one === reading ? again : one)) } : now);
    };

    // The day is complete once all of it was loaded and read
    useEffect(() => {
        if (!isDayComplete(day)) completeDayIfRead(day, readings);
    }, [day, readings, completedChapters, isDayComplete, completeDayIfRead]);

    const chapters = useMemo(() => readings.flatMap(chaptersOf), [readings]);
    const isRead = (title: string) => isChapterComplete(day, title);
    const isCompleted = isDayComplete(day);
    const placeOf = (title: string) => getChapterChunkProgress(day, title);
    const minutes = minutesFor(isCompleted ? wordsOf(readings) : wordsToRead(readings, isRead, placeOf), speechRate);

    // ─── The voice ─────────────────────────────────────────────────────────

    const isVoiceHere = voice.status !== 'idle' && voice.day === day && voice.plan === plan;
    const listening: Listening = isVoiceHere ? (voice.status === 'playing' ? 'playing' : 'paused') : isCompleted ? 'read' : isDayStarted(day) ? 'begun' : 'new';
    const listen = (id: string, asked?: readonly string[]) =>
        playBible({ plan, day, period: dayData.period, language, readings }, { id, chapters: asked });

    const handleListen = () => {
        if (listening === 'playing') pauseBible();
        else if (listening === 'paused') resumeBible();
        else listen('all');
    };
    const handleListenTo = (reading: BibleReading, index: number) => {
        const titles = chaptersOf(reading).map(({ title }) => title);
        if (isVoiceHere && voice.chapter && titles.includes(voice.chapter)) handleListen();
        else listen(`reading-${index}`, titles);
    };
    /** In the reader: from the chapter that is open. */
    const handleListenHere = () => {
        if (!reader) return;
        if (listening === 'playing') return pauseBible();
        if (listening === 'paused' && voice.chapter === reader.title) return resumeBible();
        const at = chapters.findIndex(({ title }) => title === reader.title);
        // One that was read before is read alone. Otherwise the voice goes on with the others.
        listen(`from-${reader.title}`, isRead(reader.title) ? [reader.title] : chapters.slice(at).map(({ title }) => title));
    };
    /** To the words that are being read, also when they belong to another day. */
    const [wantsVoice, setWantsVoice] = useState(false);
    const openAtVoice = () => {
        setWantsVoice(true);
        if (voice.day !== null) setDay(voice.day);
    };
    if (wantsVoice && voice.day === day && chapters.length > 0) {
        setWantsVoice(false);
        setReader({ title: voice.chapter ?? chapters[0].title, follows: true });
    }

    const openChapter = useCallback((title: string) => setReader((now) => ({ title, follows: now?.follows ?? false })), []);

    const goToDay = (next: number) => {
        setReader(null);
        setWantsVoice(false);
        setDay(next);
        window.scrollTo({ top: 0 });
    };

    // ─── After the day ─────────────────────────────────────────────────────

    const nextMissed = missedDays.find((missed) => missed !== day);
    const nextDay = nextMissed ?? (planDay !== day && !isDayComplete(planDay) ? planDay : null);
    const readingsAfter = day < PLAN_DAYS ? citationsOf(dayOfPlan(plan, day + 1)).map((citation) => nameOfReading(citation, language)).join(' · ') : null;

    return (
        <>
            <div className="bible-screen-wrapper" data-accent="bible">
                <div className="bible-container">
                    <ScreenHeader
                        title={t.title}
                        start={<IconButton label={t.back} onClick={onBack}><Icon name="all-prayers" size={24} /></IconButton>}
                        end={(
                            <>
                                {aiEnabled && <IconButton label={t.ask} onClick={() => setOpenWindow('topics')}><Sparkles size={24} /></IconButton>}
                                <IconButton label={t.settings} onClick={() => setOpenWindow('settings')}><Settings size={24} /></IconButton>
                            </>
                        )}
                    />
                    <DayHeader
                        day={day}
                        period={dayData.period}
                        startDate={bibleStartDate}
                        planDay={planDay}
                        progress={isCompleted ? 100 : progressOfDay(readings, isRead, placeOf)}
                        minutes={isVoiceHere ? minutesFor(voice.wordsLeft, speechRate) : minutes}
                        listening={listening}
                        canListen={chapters.length > 0}
                        onListen={handleListen}
                        onDay={goToDay}
                        onCalendar={() => setOpenWindow('calendar')}
                    />

                    {isYearComplete && !isCelebrationClosed && (
                        <BibleYearCelebration
                            onKeepReading={() => {
                                setDay(planDay);
                                setIsCelebrationClosed(true);
                            }}
                            onBegun={() => setDay(1)}
                        />
                    )}
                    {missedDays.length > 0 && (
                        <div className="bible-waiting">
                            <span>{t.waiting(missedDays.length)}</span>
                            <Button look="quiet" onClick={() => setOpenWindow('catch-up')}>{t.catchUp}</Button>
                        </div>
                    )}

                    <main className="bible-readings">
                        {isLoaded ? readings.map((reading, index) => {
                            const spoken = isVoiceHere && chaptersOf(reading).some(({ title }) => title === voice.chapter) ? voice.chapter : null;
                            return (
                                <ReadingCard
                                    key={`${day}-${index}`}
                                    reading={reading}
                                    isRead={isRead}
                                    spoken={spoken}
                                    isPlaying={voice.status === 'playing'}
                                    onListen={() => handleListenTo(reading, index)}
                                    onOpen={(title) => setReader({ title, follows: title === spoken })}
                                    onRetry={() => loadAgain(reading)}
                                    isLoadingAgain={reloading === reading.citation}
                                />
                            );
                        }) : <Skeleton label={t.loading} lines={6} />}
                    </main>

                    <footer className="bible-day-end">
                        {isCompleted ? (
                            <>
                                <p className="bible-amen">{t.amen}</p>
                                <p className="bible-day-done"><Check size={20} aria-hidden="true" />{t.done}</p>
                                {nextDay
                                    ? <Button onClick={() => goToDay(nextDay)}>{t.onTo} {nextDay}</Button>
                                    : readingsAfter && <p className="bible-tomorrow">{t.tomorrow} {day + 1}: {readingsAfter}</p>}
                            </>
                        ) : (
                            <Button look="secondary" onClick={() => (isWhole(readings) ? markDayComplete(day) : setOpenWindow('mark'))}>
                                <CheckCircle size={20} />{t.mark}
                            </Button>
                        )}
                        <div className="bible-source">
                            <div className="bible-source-line">
                                <a href={`https://ebible.org/details.php?id=${language === 'es' ? 'spabll' : 'eng-web-c'}`} target="_blank" rel="noopener noreferrer">{t.source}</a>
                                <IconButton label={t.details} aria-expanded={showSource} onClick={() => setShowSource(!showSource)}><Info size={18} /></IconButton>
                            </div>
                            {showSource && <p>{t.sourceDetails}</p>}
                        </div>
                    </footer>
                </div>

                {!reader && <BibleBar onOpen={openAtVoice} />}
                {reader && chapters.length > 0 && (
                    <BibleReader
                        day={day}
                        chapters={chapters}
                        title={reader.title}
                        onChapter={openChapter}
                        follows={reader.follows}
                        isRead={isRead}
                        onRead={(title) => markChapterComplete(day, title)}
                        onListen={handleListenHere}
                        onAsk={aiEnabled ? () => {
                            const reading = readings.find((one) => chaptersOf(one).some(({ title }) => title === reader.title));
                            setAiTopic({ name: `${reading?.title} (${reader.title})`, tab: 'chat' });
                        } : undefined}
                        onClose={() => setReader(null)}
                    />
                )}
                {openWindow === 'calendar' && (
                    <BibleProgressModal progress={progress} day={day} onClose={closeWindow} onDaySelect={goToDay} onCatchUp={() => setOpenWindow('catch-up')} />
                )}
                {openWindow === 'catch-up' && openDays.length > 0 && <CatchUpSheet progress={progress} onClose={closeWindow} />}
                <MarkByHand isOpen={openWindow === 'mark'} onMark={() => markDayComplete(day)} onClose={closeWindow} />
            </div>

            {/* The same windows as everywhere, with the colours of the app */}
            <AITopicSelectionModal
                isOpen={openWindow === 'topics'}
                onClose={closeWindow}
                options={openWindow === 'topics' ? topicsOf(readings, language) : []}
                onSelect={({ topicName }) => { closeWindow(); setAiTopic({ name: topicName, tab: 'chat' }); }}
                onOpenChat={() => { closeWindow(); setAiTopic({ name: 'General', tab: 'chat' }); }}
                onOpenSaved={() => { closeWindow(); setAiTopic({ name: 'General', tab: 'saved' }); }}
                language={language}
            />
            <SettingsModal isOpen={openWindow === 'settings'} onClose={closeWindow} />
            <AIModal
                isOpen={aiTopic !== null}
                onClose={() => setAiTopic(null)}
                contextStr=""
                topicName={aiTopic?.name ?? ''}
                source="Bible in a Year"
                language={language}
                startTab={aiTopic?.tab ?? 'chat'}
            />
        </>
    );
}
