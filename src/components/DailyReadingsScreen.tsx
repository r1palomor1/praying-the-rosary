import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, CheckCircle, Pause, Play, RotateCcw, Settings, Sparkles } from 'lucide-react';
import { prepareReadingVoice } from '../audio/audioOwner';
import { minutesFor } from '../bible/readingTime';
import { useAI } from '../context/AIContext';
import { useApp } from '../context/AppContext';
import { useLiturgicalDay } from '../hooks/useLiturgicalDay';
import { useToday } from '../hooks/useToday';
import { REFLECTION_ID, isAllThere, loadedDayOf, partsOf, type Part } from '../readings/parts';
import { isDayBegun, isPartRead, wordsToRead } from '../readings/readingMarks';
import { noteLoadedDay, pauseReadings, playReadings, resumeReadings } from '../readings/readingsPlayer';
import { useDailyReadings } from '../readings/useDailyReadings';
import { useReadingMarks, useReadingsPlayer } from '../readings/useReadingMarks';
import { passagesOf } from '../services/massReadings';
import type { Language } from '../types';
import { hasWords } from '../utils/bibleReadings';
import { markReadingsRead } from '../utils/dailyReadingsHistory';
import { addDays, localISODate } from '../utils/dates';
import { getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { formatCitation } from '../utils/textSanitizer';
import { AIModal } from './AIModal';
import { AITopicSelectionModal } from './AITopicSelectionModal';
import { DateStrip } from './readings/DateStrip';
import { PartReader } from './readings/PartReader';
import { ReadingPart } from './readings/ReadingPart';
import { showCardOf } from './readings/showCard';
import { ReadingsBar } from './readings/ReadingsBar';
import { topicOf, topicsOfDay } from './readings/readingTopics';
import { SettingsModalV2 as SettingsModal } from './settings/SettingsModalV2';
import { MarkByHand } from './shared/MarkByHand';
import { MissingText } from './shared/MissingText';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';
import { IconButton } from './ui/IconButton';
import { ScreenHeader } from './ui/ScreenHeader';
import { Skeleton } from './ui/Skeleton';
import './DailyReadingsScreen.css';

/** The sources have the official texts for four weeks from now. */
const DAYS_AHEAD = 28;

const WORDS = {
    en: {
        title: 'Daily Readings', back: 'Back', settings: 'Settings', ask: 'Ask AI Companion', loading: 'Loading...',
        listen: 'Listen', on: 'Go on', again: 'Listen again', pause: 'Pause', gospel: 'Only the Gospel',
        mark: 'Mark as Complete', done: 'Completed', amen: 'Amen', toToday: 'On to today’s readings', tomorrow: 'Tomorrow',
        source: 'Source', open: 'Open at USCCB', tryAgain: 'Try again',
        missing: 'The readings could not be loaded. Check your connection, or read them in your own Bible.',
        ours: 'The official text could not be loaded. These are the passages of this day’s Mass, in the words of the World English Bible.',
        slow: 'The source is slow to answer. Meanwhile, these are the passages of this day’s Mass, in the words of the World English Bible. The official text follows.',
        ourPsalm: 'The official psalm could not be loaded. This is the same psalm, in the words of the World English Bible.',
        noReflection: 'The words of the Popes could not be loaded.',
        copyToday: (time: string) => `The source does not answer. This is the copy saved today, ${time}.`,
        copy: (day: string) => `The source does not answer. This is the copy saved on ${day}.`,
    },
    es: {
        title: 'Lecturas Diarias', back: 'Volver', settings: 'Configuración', ask: 'Preguntar al Compañero IA', loading: 'Cargando...',
        listen: 'Escuchar', on: 'Seguir', again: 'Escuchar otra vez', pause: 'Pausar', gospel: 'Solo el Evangelio',
        mark: 'Marcar como Completado', done: 'Completado', amen: 'Amén', toToday: 'Ir a las lecturas de hoy', tomorrow: 'Mañana',
        source: 'Fuente', open: 'Abrir en USCCB', tryAgain: 'Intentar de nuevo',
        missing: 'Las lecturas no se pudieron cargar. Revisa tu conexión, o léelas en tu propia Biblia.',
        ours: 'El texto oficial no se pudo cargar. Estos son los pasajes de la Misa de este día, con las palabras de la Santa Biblia libre.',
        slow: 'La fuente tarda en responder. Mientras tanto, estos son los pasajes de la Misa de este día, con las palabras de la Santa Biblia libre. El texto oficial llegará después.',
        ourPsalm: 'El salmo oficial no se pudo cargar. Este es el mismo salmo, con las palabras de la Santa Biblia libre.',
        noReflection: 'Las palabras de los Papas no se pudieron cargar.',
        copyToday: (time: string) => `La fuente no responde. Esta es la copia guardada hoy, ${time}.`,
        copy: (day: string) => `La fuente no responde. Esta es la copia guardada el ${day}.`,
    },
};

const RANKS: Record<string, Record<Language, string>> = {
    SOLEMNITY: { en: 'Solemnity of', es: 'Solemnidad de' }, FEAST: { en: 'Feast of', es: 'Fiesta de' }, MEMORIAL: { en: 'Memorial of', es: 'Memoria de' },
};
/** "Feast of" before a feast, unless its name begins with something like that. */
const withRank = (title: string, rank: string, language: Language) =>
    (title && RANKS[rank] && !/^((Solemnity|Feast|Memorial|Optional Memorial|Solemnidad|Fiesta|Memoria) (of|de)|(Sunday|Domingo)) /i.test(title) ? `${RANKS[rank][language]} ${title}` : title);

/** The page of a day at the bishops of the United States. */
function pageAtUsccb(date: string, language: Language): string {
    const [year, month, day] = date.split('-');
    return `https://bible.usccb.org/${language === 'es' ? 'es/bible/lecturas' : 'bible/readings'}/${month}${day}${year.slice(2)}.cfm`;
}

/** What is read on a day, such as "John 1:19-28". Empty until it is known, and while `date` is null. */
function usePassages(date: string | null, language: Language): string {
    const asked = `${date}|${language}`;
    const [found, setFound] = useState({ asked: '', words: '' });
    useEffect(() => {
        if (!date) return;
        let isCurrent = true;
        void passagesOf(date, language).then((passages) => {
            if (isCurrent) setFound({ asked, words: passages.map((passage) => formatCitation(passage, language)).join(' · ') });
        });
        return () => { isCurrent = false; };
    }, [asked, date, language]);
    return found.asked === asked ? found.words : '';
}

type OpenWindow = 'settings' | 'topics' | 'mark' | null;

/** The readings of the Mass of one day, and the words of the Popes. A reading opens in the reader. */
export default function DailyReadingsScreen({ onBack }: { onBack: () => void }) {
    const { language, speechRate } = useApp();
    const { aiEnabled } = useAI();
    const t = WORDS[language];
    useEffect(prepareReadingVoice, []);

    const today = useToday();
    /** Null is today, also when it becomes another day. */
    const [chosen, setChosen] = useState<string | null>(null);
    const date = chosen ?? today;

    const [openWindow, setOpenWindow] = useState<OpenWindow>(null);
    const closeWindow = () => setOpenWindow(null);
    /** The part that is open in the reader. */
    const [reader, setReader] = useState<{ id: string; follows: boolean } | null>(null);
    const [aiTopic, setAiTopic] = useState<{ topicName: string; contextStr: string; source: string; tab: 'chat' | 'saved' } | null>(null);

    // ─── The texts ─────────────────────────────────────────────────────────

    const voice = useReadingsPlayer();
    const isVoiceHere = voice.status !== 'idle' && voice.date === date;
    const isInUse = reader !== null || isVoiceHere;
    const { day, savedAt, reflection, isReflectionMissing, isLate, isLoading, isReloading, isReflectionReloading, reload } = useDailyReadings(date, language, isInUse);
    const parts = useMemo(() => partsOf(day, reflection, language), [day, reflection, language]);
    const liturgy = useLiturgicalDay(date, language).celebrations[0];
    const title = withRank(day?.title || liturgy.title, liturgy.rank, language);
    const source = day?.v2?.source ?? { name: 'USCCB', url: pageAtUsccb(date, language), copyright: '' };
    const atUsccb = { name: t.open, url: pageAtUsccb(date, language) };

    const { marks, days: readDays } = useReadingMarks(date);
    const isRead = (id: string) => isPartRead(marks, id);
    const isCompleted = marks.isWholeDay || (day !== null && parts.every(({ id }) => marks.ids.includes(id)));
    const mark = (ids: string[]) => markReadingsRead(loadedDayOf(date, parts), ids);
    const markAll = () => mark(parts.map(({ id }) => id));

    // ─── The voice ─────────────────────────────────────────────────────────

    const isPlaying = isVoiceHere && voice.status === 'playing';
    const dayToHear = useMemo(() => ({ date, language, title: day?.title ?? '', parts }), [date, language, day, parts]);
    useEffect(() => noteLoadedDay(dayToHear), [dayToHear]);

    const listen = (id: string, asked?: readonly string[]) => playReadings(dayToHear, { id, asked });
    const handleListen = () => {
        if (isPlaying) pauseReadings();
        else if (isVoiceHere) resumeReadings();
        else listen('all');
    };
    /** The same for the large button, which is far from the card that is read. */
    const handleListenAbove = () => {
        const withWords = parts.filter(({ text }) => hasWords(text));
        // At the beginning the name of the day is said, which has no card
        const next = (isVoiceHere && voice.part) || withWords.find(({ id }) => !isRead(id)) || withWords[0];
        handleListen();
        if (!isPlaying && next) showCardOf(next.id);
    };
    const handleListenToGospel = (id: string) => {
        listen('gospel', [id]);
        showCardOf(id);
    };
    const handleListenTo = (id: string) => (isVoiceHere && voice.part?.id === id ? handleListen() : listen(id, [id]));
    /** In the reader: from the part that is open. */
    const handleListenHere = () => {
        if (!reader) return;
        if (isPlaying) return pauseReadings();
        if (isVoiceHere && voice.part?.id === reader.id) return resumeReadings();
        // One that was read before is read alone. Otherwise the voice goes on with the others.
        listen(reader.id, isRead(reader.id) ? [reader.id] : parts.slice(parts.findIndex(({ id }) => id === reader.id)).map(({ id }) => id));
    };

    const openPart = useCallback((id: string) => setReader((now) => ({ id, follows: now?.follows ?? false })), []);
    const open = (id: string, follows: boolean) => {
        setChosen(date); // The text stays open also after midnight
        setReader({ id, follows });
    };
    /** To the words that are being read, also when they belong to another day. */
    const [wantsVoice, setWantsVoice] = useState(false);
    const openAtVoice = () => {
        setWantsVoice(true);
        if (voice.date) setChosen(voice.date);
    };
    const first = parts.find(({ text }) => hasWords(text));
    if (wantsVoice && voice.date === date && first) {
        setWantsVoice(false);
        setReader({ id: voice.part?.id ?? first.id, follows: true });
    }

    const goToDate = (next: string) => {
        setReader(null);
        setWantsVoice(false);
        setChosen(next === localISODate() ? null : next);
        window.scrollTo({ top: 0 });
    };

    const minutes = minutesFor(isVoiceHere ? voice.wordsLeft : wordsToRead(date, parts, language, marks), speechRate);
    const gospel = parts.find(({ isGospel, text }) => isGospel && hasWords(text));
    const withGospelAlone = gospel && !isVoiceHere && !isCompleted && !isRead(gospel.id) && parts.filter(({ id }) => !isRead(id)).length > 1;
    const listenWords = isPlaying ? t.pause : isVoiceHere ? t.on : isCompleted ? t.again : isDayBegun(date) ? t.on : t.listen;

    const tomorrow = usePassages(isCompleted && date === today ? addDays(today, 1) : null, language);

    const savedOn = savedAt === null ? null : new Date(savedAt);
    const locale = language === 'es' ? 'es-ES' : 'en-US';
    const copyNote = savedOn && (localISODate(savedOn) === today
        ? t.copyToday(savedOn.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }))
        : t.copy(savedOn.toLocaleDateString(locale, { month: 'long', day: 'numeric' })));
    const askAbout = (part: Part) => setAiTopic({ ...topicOf(part, language), tab: 'chat' });
    const isReflectionNoted = isReflectionMissing && day !== null && savedAt === null && day.fromOurBible !== 'all';

    return (
        <>
            <div className="readings-screen-wrapper" data-accent="bible">
                <div className="readings-container">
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
                    <DateStrip date={date} today={today} lastDay={addDays(today, DAYS_AHEAD)} readDays={readDays} onDate={goToDate} />

                    <div className="readings-head">
                        <Icon name="church" size={22} color={getLiturgicalColorHex(liturgy.colour)} />
                        {title && <p className="readings-day-title">{title}</p>}
                        <Button className="readings-listen" onClick={handleListenAbove} disabled={!first}>
                            {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : isCompleted && !isVoiceHere ? <RotateCcw size={20} strokeWidth={2.5} /> : <Play size={22} fill="currentColor" />}
                            {listenWords}{!isPlaying && minutes > 0 && ` · ${minutes} min`}
                        </Button>
                        {withGospelAlone && (
                            <Button look="quiet" onClick={() => handleListenToGospel(gospel.id)}>
                                <BookOpen size={18} />{t.gospel} · {minutesFor(wordsToRead(date, [gospel], language, marks), speechRate)} min
                            </Button>
                        )}
                    </div>

                    {copyNote && (
                        <div className="readings-note" role="status">
                            <span>{copyNote}</span>
                            <Button look="quiet" onClick={reload} disabled={isReloading}>{isReloading ? t.loading : t.tryAgain}</Button>
                        </div>
                    )}
                    {!isLoading && !day && <MissingText message={t.missing} isLoading={isReloading} onRetry={reload} link={atUsccb} />}
                    {isLate && <p className="readings-note is-slow" role="status">{t.slow}</p>}
                    {day?.fromOurBible && !isLate && (
                        <MissingText message={day.fromOurBible === 'all' ? t.ours : t.ourPsalm} isLoading={isReloading} onRetry={reload} link={atUsccb} />
                    )}

                    <main className="readings-parts">
                        {isLoading && <Skeleton label={t.loading} lines={6} />}
                        {parts.map((part) => (
                            <ReadingPart
                                key={part.id}
                                part={part}
                                isRead={isRead(part.id)}
                                isSpoken={isVoiceHere && voice.part?.id === part.id}
                                isPlaying={isPlaying}
                                onListen={() => handleListenTo(part.id)}
                                onOpen={() => open(part.id, isVoiceHere && voice.part?.id === part.id)}
                                onRetry={reload}
                                isLoadingAgain={isReloading}
                            />
                        ))}
                        {isReflectionNoted && (
                            <div className="readings-note" role="status">
                                <span>{t.noReflection}</span>
                                <Button look="quiet" onClick={reload} disabled={isReflectionReloading}>{isReflectionReloading ? t.loading : t.tryAgain}</Button>
                            </div>
                        )}
                    </main>

                    {day && (
                        <footer className="readings-end">
                            {isCompleted ? (
                                <>
                                    <p className="readings-amen">{t.amen}</p>
                                    <p className="readings-done"><Check size={20} aria-hidden="true" />{t.done}</p>
                                    {date < today && !readDays.has(today) && <Button onClick={() => goToDate(today)}>{t.toToday}</Button>}
                                    {tomorrow && <p className="readings-tomorrow">{t.tomorrow}: {tomorrow}</p>}
                                </>
                            ) : (
                                <Button look="secondary" onClick={() => (isAllThere(parts) ? markAll() : setOpenWindow('mark'))}>
                                    <CheckCircle size={20} />{t.mark}
                                </Button>
                            )}
                            <div className="readings-source">
                                <div className="readings-source-links">
                                    <a href={source.url} target="_blank" rel="noopener noreferrer">{t.source}: {source.name}</a>
                                    {parts.some(({ id }) => id === REFLECTION_ID) && (
                                        <a href={language === 'es' ? 'https://www.vaticannews.va/es/evangelio-de-hoy.html' : 'https://www.vaticannews.va/en/word-of-the-day.html'} target="_blank" rel="noopener noreferrer">Vatican News</a>
                                    )}
                                </div>
                                {source.copyright && <p className="readings-copyright">{source.copyright}</p>}
                            </div>
                        </footer>
                    )}
                </div>

                {!reader && <ReadingsBar onOpen={openAtVoice} />}
                {reader && parts.length > 0 && (
                    <PartReader
                        date={date}
                        parts={parts}
                        id={reader.id}
                        onPart={openPart}
                        follows={reader.follows}
                        isRead={isRead}
                        onRead={(id) => mark([id])}
                        onListen={handleListenHere}
                        onAsk={aiEnabled ? () => {
                            const part = parts.find(({ id }) => id === reader.id);
                            if (part) askAbout(part);
                        } : undefined}
                        onClose={() => setReader(null)}
                    />
                )}
                <MarkByHand isOpen={openWindow === 'mark'} onMark={markAll} onClose={closeWindow} />
            </div>

            {/* The same windows as everywhere, with the colours of the app */}
            <AITopicSelectionModal
                isOpen={openWindow === 'topics'}
                onClose={closeWindow}
                options={openWindow === 'topics' ? topicsOfDay(parts, language) : []}
                onSelect={({ topicName, contextStr, source: from }) => { closeWindow(); setAiTopic({ topicName, contextStr, source: from, tab: 'chat' }); }}
                onOpenChat={() => { closeWindow(); setAiTopic({ topicName: 'General', contextStr: '', source: 'Daily Readings', tab: 'chat' }); }}
                onOpenSaved={() => { closeWindow(); setAiTopic({ topicName: 'General', contextStr: '', source: 'Daily Readings', tab: 'saved' }); }}
                language={language}
            />
            <SettingsModal isOpen={openWindow === 'settings'} onClose={closeWindow} />
            <AIModal
                isOpen={aiTopic !== null}
                onClose={() => setAiTopic(null)}
                contextStr={aiTopic?.contextStr ?? ''}
                topicName={aiTopic?.topicName ?? ''}
                source={aiTopic?.source ?? 'Daily Readings'}
                language={language}
                startTab={aiTopic?.tab ?? 'chat'}
            />
        </>
    );
}
