import { useState, useEffect, useRef } from 'react';
import {
    Settings as SettingsIcon,
    ChevronDown,
    Play,
    Square,
    Calendar,
    CheckCircle,
    RotateCcw,
    Sparkles
} from 'lucide-react';
import { Icon } from './ui/Icon';
import { useApp } from '../context/AppContext';
import { useDataVersion } from '../data-safety/dataEvents';
import { prepareReadingVoice, speakerFor } from '../audio/audioOwner';
import {
    killDailyReadingsPlayback,
    getDailyReadingsActiveId,
    getDailyReadingsActiveChunkIndex,
    getDailyReadingsPlaying
} from '../hooks/useDailyReadingsPlayback';
import { getDailyReadingChunks, chunkBibleText, placeInReading, withoutVerseOfResponse } from '../utils/bibleParser';
import { hasWords } from '../utils/bibleReadings';
import { READINGS_CHANGED_EVENT, markReadingsRead, type LoadedDay } from '../utils/dailyReadingsHistory';
import { SettingsModalV2 as SettingsModal } from './settings/SettingsModalV2';
import { apiGet } from '../services/apiClient';
import { loadReadings, type DayOfReadings } from '../services/massReadings';
import { fetchLiturgicalDay, getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { citationForVoice } from '../utils/citationForVoice';
import { formatCitation } from '../utils/textSanitizer';
import { useAI } from '../context/AIContext';
import { AIModal } from './AIModal';
import { AITopicSelectionModal, type TopicOption } from './AITopicSelectionModal';
import { MarkByHand } from './shared/MarkByHand';
import { MissingText } from './shared/MissingText';
import './DailyReadingsScreen.css';

interface DailyReflection {
    title: string;
    content: string;
    date: string;
}

/** As long as quick play waits. */
const TIME_LIMIT_MS = 20_000;

/** Null when it could not be loaded, so that one source that fails does not take the other one with it. */
const load = <T,>(route: string, query: Record<string, string>): Promise<T | null> =>
    apiGet<T>(route, query, { limitMs: TIME_LIMIT_MS }).catch((error) => {
        console.warn('[Readings]', error);
        return null;
    });

/** What is read here goes on when the screen is left. When something else begins to speak, it stops. */
const speaker = speakerFor('readings', killDailyReadingsPlayback);

export default function DailyReadingsScreen({ onBack }: { onBack: () => void }) {
    const { language } = useApp();
    useEffect(prepareReadingVoice, []);
    const [currentDate, setCurrentDate] = useState(new Date());
    const [data, setData] = useState<DayOfReadings | null>(null);
    // The day `data` belongs to, YYYY-MM-DD
    const [loadedDate, setLoadedDate] = useState('');
    const [reflection, setReflection] = useState<DailyReflection | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAskingToMark, setIsAskingToMark] = useState(false);
    const [isPlaying, setIsPlaying] = useState(() => getDailyReadingsPlaying());
    const [currentlyPlayingId, setCurrentlyPlayingId] = useState<string | null>(() => getDailyReadingsPlaying() ? (getDailyReadingsActiveId() || 'all') : null);
    const [activeChapterId, setActiveChapterId] = useState<string | null>(() => getDailyReadingsActiveId());
    const [activeChunkIndex, setActiveChunkIndex] = useState<number | null>(() => getDailyReadingsActiveChunkIndex());
    const [showSettings, setShowSettings] = useState(false);
    const [liturgicalColor, setLiturgicalColor] = useState('#a87d3e');
    const [liturgicalData, setLiturgicalData] = useState<any>(null);
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

    // AI Companion State
    const { aiEnabled } = useAI();
    const [isAIModalOpen, setIsAIModalOpen] = useState(false);
    const [isAITopicModalOpen, setIsAITopicModalOpen] = useState(false);
    const [aiContextText, setAiContextText] = useState('');
    const [aiTopicName, setAiTopicName] = useState('');
    const [aiSource, setAiSource] = useState('Daily Readings');
    const [aiStartTab, setAiStartTab] = useState<'chat' | 'saved'>('chat');

    const handleSelectAITopic = (option: TopicOption) => {
        setIsAITopicModalOpen(false);
        setAiTopicName(option.topicName);
        setAiContextText(option.contextStr);
        setAiSource(option.source);
        setAiStartTab('chat');
        setIsAIModalOpen(true);
    };

    const handleOpenGlobalChat = () => {
        setIsAITopicModalOpen(false);
        setAiTopicName('General');
        setAiContextText('');
        setAiStartTab('chat');
        setIsAIModalOpen(true);
    };

    const handleOpenGlobalSaved = () => {
        setIsAITopicModalOpen(false);
        setAiTopicName('General');
        setAiContextText('');
        setAiStartTab('saved');
        setIsAIModalOpen(true);
    };

    const getAITopics = (): TopicOption[] => {
        const options: TopicOption[] = [];

        if (readingsToRender) {
            readingsToRender.forEach((reading, rIdx) => {
                if (!hasWords(reading.text)) return;
                const citationFormatted = formatCitation(reading.citation, language);
                const titleWithCitation = reading.citation
                    ? `${normalizeReadingTitle(reading.title)} (${citationFormatted})`
                    : (language === 'es' ? 'Lectura' : 'Reading');

                options.push({
                    id: `reading-${rIdx}`,
                    type: 'chapter',
                    title: reading.citation ? citationFormatted : normalizeReadingTitle(reading.title),
                    subtitle: '',
                    contextStr: reading.text,
                    topicName: titleWithCitation,
                    source: 'Daily Readings',
                    previewText: reading.text ? (reading.text.length > 90 ? reading.text.substring(0, 90).replace(/\s+[^\s]*$/, '...') : reading.text) : '',
                    iconType: reading.title.toLowerCase().includes('gospel') || reading.title.toLowerCase().includes('evangelio') ? 'book' : 'reading',
                    eyebrow: normalizeReadingTitle(reading.title)
                });
            });
        }

        if (reflection) {
            options.push({
                id: 'reflection',
                type: 'chapter',
                title: reflection.title,
                subtitle: '',
                contextStr: reflection.content,
                topicName: reflection.title,
                source: 'Words of the Pope',
                previewText: reflection.content ? (reflection.content.length > 90 ? reflection.content.substring(0, 90).replace(/\s+[^\s]*$/, '...') : reflection.content) : '',
                iconType: 'chat',
                eyebrow: language === 'es' ? 'Palabras del Papa' : 'Words of the Pope'
            });
        }

        options.push({
            id: 'div-general',
            type: 'divider',
            title: '',
            topicName: '',
            source: '',
            contextStr: ''
        });

        options.push({
            id: 'general',
            type: 'general',
            title: language === 'es' ? '¿Sobre qué más preferirías discutir o reflexionar?' : 'What else would you prefer to discuss or reflect on?',
            topicName: language === 'es' ? `Reflexión General - Lecturas Diarias` : `General Reflection - Daily Readings`,
            contextStr: '',
            source: 'Daily Readings',
            iconType: 'chat',
            eyebrow: language === 'es' ? 'General' : 'General'
        });

        return options;
    };

    const handleOpenAI = (e: React.MouseEvent, title: string, text: string, source = 'Daily Readings') => {
        e.stopPropagation();
        setAiTopicName(title);
        setAiContextText(text);
        setAiSource(source);
        setAiStartTab('chat');
        setIsAIModalOpen(true);
    };

    // Initialize from localStorage with current date
    const [completedItems, setCompletedItems] = useState<string[]>(() => {
        const dateKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
        const saved = localStorage.getItem(`dailyReadings_completed_${dateKey}`);
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch {
                return [];
            }
        }
        return [];
    });

    // Helper for date-keyed localStorage
    const getDateKey = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    const getReadingChunkProgress = (readingId: string): number => {
        const dateKey = getDateKey(currentDate);
        const val = localStorage.getItem(`dailyReadings_chunk_progress_${dateKey}_${readingId}`);
        return val ? parseInt(val, 10) : -1;
    };

    const saveReadingChunkProgress = (readingId: string, chunkIndex: number) => {
        const dateKey = getDateKey(currentDate);
        localStorage.setItem(`dailyReadings_chunk_progress_${dateKey}_${readingId}`, chunkIndex.toString());
    };

    const clearReadingChunkProgress = (readingId: string) => {
        const dateKey = getDateKey(currentDate);
        localStorage.removeItem(`dailyReadings_chunk_progress_${dateKey}_${readingId}`);
    };

    /** The day on the screen, with what was loaded for it. */
    const getLoadedDay = (): LoadedDay => {
        const date = getDateKey(currentDate);
        const readings = loadedDate === date ? data?.readings ?? [] : [];
        return { date, readingIds: readings.map((_, i) => `usccb-${i}`), hasReflection: reflection !== null };
    };

    // Mark a single section as manually read
    const markSectionComplete = (id: string, collapse = true) => {
        markReadingsRead(getLoadedDay(), [id]);
        if (collapse) {
            setExpandedSections(prev => ({ ...prev, [id]: false }));
        }
    };

    // Mark ALL sections complete at once
    const markAllComplete = () => {
        const day = getLoadedDay();
        markReadingsRead(day, day.hasReflection ? [...day.readingIds, 'reflection'] : day.readingIds);
    };

    const blessingText = language === 'es'
        ? 'La lectura se ha completado. Que Dios te bendiga por tu fiel devoción.'
        : 'The reading is now complete. May God bless you for your faithful devotion.';

    // Load completedItems from localStorage when date changes, and after an import, its undo or a restore
    const storedVersion = useDataVersion(['readings']);
    useEffect(() => {
        const dateKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
        const saved = localStorage.getItem(`dailyReadings_completed_${dateKey}`);
        if (saved) {
            try {
                setCompletedItems(JSON.parse(saved));
            } catch {
                setCompletedItems([]);
            }
        } else {
            setCompletedItems([]);
        }

        // Marked here, or by a reading that goes on. It can belong to another day than the one shown.
        const handleReadingsChanged = (e: Event) => {
            const { date, completed } = (e as CustomEvent).detail;
            if (date === dateKey) setCompletedItems(completed);
        };
        window.addEventListener(READINGS_CHANGED_EVENT, handleReadingsChanged);
        return () => window.removeEventListener(READINGS_CHANGED_EVENT, handleReadingsChanged);
    }, [currentDate, storedVersion]);

    const fetchReadings = async (date: Date) => {
        // Only kill audio the screen itself started (isPlaying = screen's Play All / individual player).
        // Church icon audio is tracked by the hook, not this screen's isPlaying state,
        // so it is intentionally preserved when user navigates in or changes date.
        if (isPlaying) {
            speaker.stop();
            setIsPlaying(false);
            setCurrentlyPlayingId(null);
            setActiveChapterId(null);
        }

        setLoading(true);

        try {
            const liturgy = await fetchLiturgicalDay(date, language);
            const color = getLiturgicalColorHex(liturgy.celebrations[0].colour);
            setLiturgicalColor(color);
            setLiturgicalData(liturgy);

            const usccbData = await loadReadings(getDateKey(date), language);
            setData(usccbData);
            if (usccbData) setLoadedDate(getDateKey(date));

            const vatican = await load<{ reflection: DailyReflection | null }>('vatican-reflection', { date: getDateKey(date), lang: language });
            setReflection(vatican?.reflection ?? null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchReadings(currentDate);
        }, 300);
        return () => clearTimeout(timer);
    }, [currentDate, language]);

    // The reading goes on when this screen is left, so there is nothing to clean up here.

    // Listen for playState, readingActive and chunkActive events
    useEffect(() => {
        // Stop audio if user enters the screen from main UI playing state
        if (getDailyReadingsPlaying()) {
            killDailyReadingsPlayback();
        }

        const handlePlayState = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            setIsPlaying(detail.playing);
            if (detail.playing) {
                setCurrentlyPlayingId(detail.id || detail.type || 'all');
            } else {
                setCurrentlyPlayingId(null);
                setActiveChapterId(null);
                setActiveChunkIndex(null);
            }
        };
        const handleReadingActive = (e: Event) => {
            const id = (e as CustomEvent).detail.id as string | null;
            setActiveChapterId(id);
        };
        const handleChunkActive = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            setActiveChunkIndex(detail.chunkIndex);
        };

        window.addEventListener('dailyReading:playState', handlePlayState);
        window.addEventListener('dailyReading:readingActive', handleReadingActive);
        window.addEventListener('dailyReading:chunkActive', handleChunkActive);

        return () => {
            window.removeEventListener('dailyReading:playState', handlePlayState);
            window.removeEventListener('dailyReading:readingActive', handleReadingActive);
            window.removeEventListener('dailyReading:chunkActive', handleChunkActive);
        };
    }, []);

    const toggleSection = (id: string) => {
        setExpandedSections(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const normalizeReadingTitle = (title: string): string => {
        const romanToOrdinal: Record<string, string> = {
            'I': language === 'es' ? 'Primera Lectura' : 'First Reading',
            'II': language === 'es' ? 'Segunda Lectura' : 'Second Reading',
            'III': language === 'es' ? 'Tercera Lectura' : 'Third Reading'
        };

        const match = title.match(/Reading\s+([IVX]+)/i);
        if (match && romanToOrdinal[match[1]]) {
            return romanToOrdinal[match[1]];
        }
        return title;
    };

    const renderReadingText = (text: string, readingId: string) => {
        let cleanText = text.replace(/\u003cbr\s*\/?\u003e/gi, '\n');
        cleanText = withoutVerseOfResponse(cleanText);

        const lines = cleanText.split('\n');
        let absoluteIndex = 0;

        return lines.map((line, lineIndex) => {
            const trimmed = line.trim();
            if (!trimmed) return null;

            let clean = trimmed
                .replace(/<[^>]+>/g, '')
                .replace(/&nbsp;/g, ' ')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>');
            clean = clean.replace(/\[\s*\d+\s*\]/g, '');
            clean = clean.replace(/\(\d+.*?\)/g, '');

            const startsWithR = /^(R\.|R\/\.)\s/.test(trimmed);
            const endsWithR = /\s+(R\.|R\/\.)$/.test(trimmed);

            const responseWord = language === 'es' ? 'Respuesta.' : 'Response.';
            const spokenClean = clean.replace(/R\.|R\/\./g, responseWord);
            const lineChunks = chunkBibleText(spokenClean);

            if (startsWithR || endsWithR) {
                return (
                    <p
                        key={lineIndex}
                        style={{
                            fontWeight: '700',
                            color: liturgicalColor,
                            margin: '1.25rem 0 0.5rem 0',
                            display: 'block'
                        }}
                    >
                        {lineChunks.map((chunk, cIdx) => {
                            const currentIdx = absoluteIndex++;
                            const isGlobalActive = getDailyReadingsPlaying();
                            const isCurrentReadingActive = activeChapterId === readingId;
                            const isActive = (isPlaying || isGlobalActive) && isCurrentReadingActive && activeChunkIndex === currentIdx;
                            const isNext = (isPlaying || isGlobalActive) && isCurrentReadingActive && activeChunkIndex !== null && (activeChunkIndex + 1) === currentIdx;

                            let highlightStyle: React.CSSProperties = {
                                transition: 'all 0.3s ease',
                            };

                            if (isActive) {
                                highlightStyle = {
                                    ...highlightStyle,
                                    color: '#D4AF37', // Gold
                                    fontWeight: 'bold',
                                    textShadow: '0 0 8px rgba(212, 175, 55, 0.3)',
                                    backgroundColor: 'rgba(212, 175, 55, 0.1)',
                                    padding: '0 4px',
                                    borderRadius: '4px'
                                };
                            } else if (isNext) {
                                highlightStyle = {
                                    ...highlightStyle,
                                    color: '#ffffff', // Bright white
                                    fontWeight: '500',
                                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                                    padding: '0 4px',
                                    borderRadius: '4px'
                                };
                            }

                            return (
                                <span key={cIdx} style={highlightStyle}>
                                    {chunk}{' '}
                                </span>
                            );
                        })}
                    </p>
                );
            }

            const verseStyle: React.CSSProperties = { margin: '0.4rem 0', display: 'block' };

            return (
                <p key={lineIndex} style={verseStyle}>
                    {lineChunks.map((chunk, cIdx) => {
                        const currentIdx = absoluteIndex++;
                        const isGlobalActive = getDailyReadingsPlaying();
                        const isCurrentReadingActive = activeChapterId === readingId;
                        const isActive = (isPlaying || isGlobalActive) && isCurrentReadingActive && activeChunkIndex === currentIdx;
                        const isNext = (isPlaying || isGlobalActive) && isCurrentReadingActive && activeChunkIndex !== null && (activeChunkIndex + 1) === currentIdx;

                        let highlightStyle: React.CSSProperties = {
                            transition: 'all 0.3s ease',
                        };

                        if (isActive) {
                            highlightStyle = {
                                ...highlightStyle,
                                color: '#D4AF37', // Gold
                                fontWeight: 'bold',
                                textShadow: '0 0 8px rgba(212, 175, 55, 0.3)',
                                backgroundColor: 'rgba(212, 175, 55, 0.1)',
                                padding: '0 4px',
                                borderRadius: '4px'
                            };
                        } else if (isNext) {
                            highlightStyle = {
                                ...highlightStyle,
                                color: '#ffffff', // Bright white
                                fontWeight: '500',
                                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                                padding: '0 4px',
                                borderRadius: '4px'
                            };
                        }

                        return (
                            <span key={cIdx} style={highlightStyle}>
                                {chunk}{' '}
                            </span>
                        );
                    })}
                </p>
            );
        });
    };

    const checkWillCompleteDaily = (playingId: string) => {
        const allIds = data?.readings.map((_, i) => `usccb-${i}`) || [];
        if (reflection) allIds.push('reflection');
        const uncompleted = allIds.filter(id => !completedItems.includes(id));
        return uncompleted.length > 0 && uncompleted.every(id => id === playingId);
    };

    const handlePlayContent = async (e: React.MouseEvent, id: string, title: string, text: string, citation?: string) => {
        e.stopPropagation();
        
        // Kill any global playback first
        killDailyReadingsPlayback();

        if (isPlaying && currentlyPlayingId === id) {
            speaker.stop();
            setIsPlaying(false);
            setCurrentlyPlayingId(null);
            setActiveChapterId(null);
            setActiveChunkIndex(null);
            window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
        } else {
            // Stop any current local playback first
            speaker.stop();

            const normTitle = normalizeReadingTitle(title);
            const savedProgress = placeInReading(text, language, getReadingChunkProgress(id));
            const skipHeaders = savedProgress >= 0;

            const day = getLoadedDay();
            const segments: any[] = [];
            
            const place = citationForVoice(citation, language);
            if (!skipHeaders) for (const [words, postPause] of place ? [[normTitle, 500], [place, 800]] as const : [[normTitle, 800]] as const) {
                segments.push({
                    text: words,
                    gender: 'female' as const,
                    postPause,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(null);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: null } }));
                    }
                });
            }

            const chunks = getDailyReadingChunks(text, language);
            chunks.forEach((chunk, chunkIndex) => {
                if (savedProgress >= 0 && chunkIndex <= savedProgress) {
                    return;
                }

                const isLast = chunkIndex === chunks.length - 1;
                segments.push({
                    text: chunk,
                    gender: 'female' as const,
                    postPause: isLast ? 0 : 300,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(chunkIndex);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex } }));
                        
                        if (isLast) {
                            clearReadingChunkProgress(id);
                        } else {
                            saveReadingChunkProgress(id, chunkIndex);
                        }
                    },
                    onEnd: isLast ? () => markReadingsRead(day, [id]) : undefined
                });
            });

            if (checkWillCompleteDaily(id)) {
                segments.push({
                    text: blessingText,
                    gender: 'female' as const,
                    postPause: 1000,
                    onStart: () => {
                        setActiveChapterId(null);
                        setActiveChunkIndex(null);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
                    }
                });
            }

            setIsPlaying(true);
            setCurrentlyPlayingId(id);

            window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: true, id } }));

            const handleEnd = () => {
                setIsPlaying(false);
                setCurrentlyPlayingId(null);
                setActiveChapterId(null);
                setActiveChunkIndex(null);
                window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
                window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
            };

            try {
                speaker.speak(segments, handleEnd);
            } catch (error) {
                console.error("Audio error", error);
                setIsPlaying(false);
                setCurrentlyPlayingId(null);
                setActiveChapterId(null);
                setActiveChunkIndex(null);
                window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
                window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
            }
        }
    };

    const handlePlayAll = async () => {
        // Kill any in-flight church icon audio before toggling Play All
        killDailyReadingsPlayback();

        if (isPlaying && currentlyPlayingId === 'all') {
            speaker.stop();
            setIsPlaying(false);
            setCurrentlyPlayingId(null);
            setActiveChapterId(null);
            setActiveChunkIndex(null);
            window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
            return;
        }

        const readingsToPlay = data?.readings;
        if (!readingsToPlay?.some(({ text }) => hasWords(text))) return;

        const day = getLoadedDay();
        const segments: any[] = [];

        const titleFallback = dayTitle;

        const allIds = getPlayableIds();
        const isAllComplete = allIds.every(id => completedItems.includes(id));

        // Skip day intro if we are resuming any reading
        let skipDayIntro = false;
        let isFirstCheck = true;
        allIds.forEach(id => {
            if (isFirstCheck) {
                const prog = getReadingChunkProgress(id);
                if (prog >= 0) {
                    skipDayIntro = true;
                }
                isFirstCheck = false;
            }
        });

        if (titleFallback && !skipDayIntro) {
            segments.push({
                text: titleFallback,
                gender: 'female' as const,
                postPause: 1000,
                onStart: () => {
                    setActiveChapterId(null);
                    setActiveChunkIndex(null);
                    window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                    window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
                }
            });
        }

        readingsToPlay.forEach((reading, index) => {
            const id = `usccb-${index}`;
            if (!hasWords(reading.text)) return;
            if (!isAllComplete && completedItems.includes(id)) return; // Skip if already completed unless replaying
            
            const savedProgress = placeInReading(reading.text, language, getReadingChunkProgress(id));
            const skipHeaders = savedProgress >= 0;

            const place = citationForVoice(reading.citation, language);
            const readingTitle = normalizeReadingTitle(reading.title);
            if (!skipHeaders) for (const [words, postPause] of place ? [[readingTitle, 500], [place, 800]] as const : [[readingTitle, 800]] as const) {
                segments.push({
                    text: words,
                    gender: 'female' as const,
                    postPause,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(null);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: null } }));
                    }
                });
            }

            const chunks = getDailyReadingChunks(reading.text, language);
            chunks.forEach((chunk, cIndex) => {
                if (savedProgress >= 0 && cIndex <= savedProgress) {
                    return;
                }

                const isLast = cIndex === chunks.length - 1;
                segments.push({
                    text: chunk,
                    gender: 'female' as const,
                    postPause: isLast ? 1500 : 300,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(cIndex);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: cIndex } }));
                        
                        if (isLast) {
                            clearReadingChunkProgress(id);
                        } else {
                            saveReadingChunkProgress(id, cIndex);
                        }
                    },
                    onEnd: isLast ? () => markReadingsRead(day, [id]) : undefined
                });
            });
        });

        if (reflection && (isAllComplete || !completedItems.includes('reflection'))) {
            const id = 'reflection';
            const savedProgress = placeInReading(reflection.content, language, getReadingChunkProgress(id));
            const skipHeaders = savedProgress >= 0;

            if (!skipHeaders) {
                segments.push({
                    text: reflection.title,
                    gender: 'female' as const,
                    postPause: 800,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(null);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: null } }));
                    }
                });
            }

            const chunks = getDailyReadingChunks(reflection.content, language);
            chunks.forEach((chunk, cIndex) => {
                if (savedProgress >= 0 && cIndex <= savedProgress) {
                    return;
                }

                const isLast = cIndex === chunks.length - 1;
                segments.push({
                    text: chunk,
                    gender: 'female' as const,
                    postPause: isLast ? 0 : 300,
                    onStart: () => {
                        setActiveChapterId(id);
                        setActiveChunkIndex(cIndex);
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: cIndex } }));
                        
                        if (isLast) {
                            clearReadingChunkProgress(id);
                        } else {
                            saveReadingChunkProgress(id, cIndex);
                        }
                    },
                    onEnd: isLast ? () => markReadingsRead(day, [id]) : undefined
                });
            });
        }

        if (segments.length === 0) return;

        // The blessing says that the reading is complete
        if (!isSomethingMissing) segments.push({
            text: blessingText,
            gender: 'female' as const,
            postPause: 1000,
            onStart: () => {
                setActiveChapterId(null);
                setActiveChunkIndex(null);
                window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
            }
        });

        setIsPlaying(true);
        setCurrentlyPlayingId('all');

        window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: true, id: 'all' } }));

        const handleEnd = () => {
            setIsPlaying(false);
            setCurrentlyPlayingId(null);
            setActiveChapterId(null);
            setActiveChunkIndex(null);
            window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
        };

        try {
            speaker.speak(segments, handleEnd);
        } catch (error) {
            console.error("Audio error", error);
            setIsPlaying(false);
            setCurrentlyPlayingId(null);
            setActiveChapterId(null);
            setActiveChunkIndex(null);
            window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
        }
    };

    const inputRef = useRef<HTMLInputElement>(null);
    const triggerDatePicker = () => {
        if (inputRef.current) {
            // @ts-ignore
            if (typeof inputRef.current.showPicker === 'function') {
                // @ts-ignore
                inputRef.current.showPicker();
            } else {
                inputRef.current.click();
            }
        }
    };

    const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.value) {
            const [y, m, d] = e.target.value.split('-').map(Number);
            const newDate = new Date(y, m - 1, d);
            setCurrentDate(newDate);
            fetchReadings(newDate); // Fetch immediately — avoids iOS two-tap / "Set" button requirement
        }
    };

    const yyyy = currentDate.getFullYear();
    const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
    const dd = String(currentDate.getDate()).padStart(2, '0');
    const htmlDateStr = `${yyyy}-${mm}-${dd}`;

    const readingsToRender = data?.readings;
    const source = data?.v2?.source ?? { name: 'USCCB', url: 'https://bible.usccb.org/', copyright: '' };
    // Vatican News gives no title for the day, and then the calendar has one
    const dayTitle = data?.title || liturgicalData?.celebrations?.[0]?.title || '';
    const isSomethingMissing = !readingsToRender?.length || readingsToRender.some(({ text }) => !hasWords(text));

    /** What can be read aloud. A text that was not loaded is not among it. */
    const getPlayableIds = () => [
        ...(readingsToRender ?? []).flatMap(({ text }, i) => (hasWords(text) ? [`usccb-${i}`] : [])),
        ...(reflection ? ['reflection'] : []),
    ];
    const hasReadingsToPlay = !loading && getPlayableIds().some((id) => id !== 'reflection');
    const missingReadings = language === 'es'
        ? 'Las lecturas no se pudieron cargar. Revisa tu conexión, o léelas en tu propia Biblia.'
        : 'The readings could not be loaded. Check your connection, or read them in your own Bible.';
    const ourBibleNote = data?.fromOurBible === 'all'
        ? (language === 'es'
            ? 'El texto oficial no se pudo cargar. Estos son los pasajes de la Misa de este día, con las palabras de la Santa Biblia libre.'
            : 'The official text could not be loaded. These are the passages of this day’s Mass, in the words of the World English Bible.')
        : (language === 'es'
            ? 'El salmo oficial no se pudo cargar. Este es el mismo salmo, con las palabras de la Santa Biblia libre.'
            : 'The official psalm could not be loaded. This is the same psalm, in the words of the World English Bible.');
    const missingReading = language === 'es'
        ? 'Este texto no se pudo cargar. También puedes leerlo en tu propia Biblia.'
        : 'This text could not be loaded. You can also read it in your own Bible.';

    return (
        <div className="readings-screen-wrapper">
            <div className="readings-container">
                <header className="sacred-header">
                    <div className="header-top-row">
                        <div className="header-side-group left">
                            <button className="icon-btn-ghost" onClick={onBack} aria-label={language === 'es' ? 'Volver' : 'Back'}>
                                <Icon name="all-prayers" size={24} />
                            </button>
                        </div>

                        <h1 className="header-title">
                            {language === 'es' ? 'Lecturas Diarias' : 'Daily Readings'}
                        </h1>

                        <div className="header-side-group right">
                            {aiEnabled && (
                                <button
                                    className="icon-btn-ghost"
                                    onClick={() => setIsAITopicModalOpen(true)}
                                    style={{ color: '#d4af37' }}
                                    aria-label={language === 'es' ? 'Preguntar al Compañero IA' : 'Ask AI Companion'}
                                >
                                    <Sparkles size={24} />
                                </button>
                            )}
                            <button
                                className="icon-btn-ghost"
                                onClick={() => setShowSettings(true)}
                                aria-label={language === 'es' ? 'Configuración' : 'Settings'}
                            >
                                <SettingsIcon size={24} />
                            </button>
                        </div>
                    </div>

                    <div className="date-row">
                        <span className="date-text">
                            {currentDate.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', {
                                month: 'long', day: 'numeric'
                            }).toUpperCase()}
                        </span>
                        <div style={{ position: 'relative', display: 'flex' }}>
                            <button
                                className="icon-btn-ghost"
                                style={{ width: '24px', height: '24px', color: 'var(--color-primary)' }}
                                onClick={triggerDatePicker}
                                aria-label={language === 'es' ? 'Elegir fecha' : 'Select Date'}
                            >
                                <Calendar size={18} />
                            </button>
                            <input
                                ref={inputRef}
                                type="date"
                                value={htmlDateStr}
                                onChange={handleDateChange}
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    width: '100%',
                                    height: '100%',
                                    opacity: 0,
                                    pointerEvents: 'none'
                                }}
                            />
                        </div>
                    </div>

                    <div className="controls-row" style={{ justifyContent: 'center', flexWrap: 'nowrap', gap: '1rem', width: '100%' }}>
                        <div style={{ flexShrink: 0, width: '32px' }}></div>

                        <div className="liturgical-title-center" style={{
                            color: liturgicalColor,
                            fontFamily: 'var(--font-heading)',
                            fontSize: '1.1rem',
                            fontWeight: 600,
                            letterSpacing: '0.05em',
                            textAlign: 'center',
                            flex: 1,
                            padding: '0 0.5rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                            textTransform: 'uppercase'
                        }}>
                            {(() => {
                                const titleSource = dayTitle;
                                const hasRankPrefix = /^((Solemnity|Feast|Memorial|Optional Memorial|Solemnidad|Fiesta|Memoria) (of|de)|(Sunday|Domingo)) /i.test(titleSource);

                                if (!hasRankPrefix && liturgicalData?.celebrations?.[0]?.rank) {
                                    const rank = liturgicalData.celebrations[0].rank;
                                    const rankLabel = rank === 'SOLEMNITY' ? (language === 'es' ? 'Solemnidad de' : 'Solemnity of') :
                                        rank === 'FEAST' ? (language === 'es' ? 'Fiesta de' : 'Feast of') :
                                            rank === 'MEMORIAL' ? (language === 'es' ? 'Memoria de' : 'Memorial of') : '';
                                    if (rankLabel) return `${rankLabel} ${titleSource}`;
                                }
                                return titleSource;
                            })()}
                        </div>

                        <div style={{ flexShrink: 0, width: '32px' }}></div>
                    </div>

                    <div className="decorative-divider" style={{ opacity: 0.6, marginTop: '1rem', marginBottom: '1.5rem' }}>
                        <div className="divider-line divider-line-left" style={{ backgroundColor: liturgicalColor }}></div>
                        <Icon name="church" className="divider-icon" color={liturgicalColor} />
                        <div className="divider-line divider-line-right" style={{ backgroundColor: liturgicalColor }}></div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0' }}>
                        {(() => {
                            const allIds = getPlayableIds();
                            const isAllComplete = allIds.length > 0 && allIds.every(id => completedItems.includes(id));

                            return (
                                <button
                                    className="play-all-btn-large"
                                    onClick={handlePlayAll}
                                    aria-label={isPlaying && currentlyPlayingId === 'all' ? (language === 'es' ? 'Detener todo' : 'Stop All') : (isAllComplete ? (language === 'es' ? 'Repetir todo' : 'Replay All') : (language === 'es' ? 'Reproducir todo' : 'Play All'))}
                                    disabled={!hasReadingsToPlay}
                                    style={{ opacity: hasReadingsToPlay ? 1 : 0.3, width: '3.5rem', height: '3.5rem' }}
                                >
                                    {isPlaying && currentlyPlayingId === 'all' ? (
                                        <Square size={20} fill="currentColor" />
                                    ) : isAllComplete ? (
                                        <RotateCcw size={24} fill="none" strokeWidth={2.5} style={{ marginLeft: '1px' }} />
                                    ) : (
                                        <Play size={24} fill="currentColor" style={{ marginLeft: '4px' }} />
                                    )}
                                </button>
                            );
                        })()}
                    </div>
                </header>

                <main className="sacred-content">
                    {loading && (
                        <div className="loading-container">
                            <div className="loading-spinner"></div>
                            <div className="loading-text">{language === 'es' ? 'Cargando...' : 'Loading...'}</div>
                        </div>
                    )}

                    {!loading && !readingsToRender?.length && (
                        <MissingText message={missingReadings} onRetry={() => fetchReadings(currentDate)} />
                    )}

                    {!loading && data?.fromOurBible && <MissingText message={ourBibleNote} onRetry={() => fetchReadings(currentDate)} />}

                    {!loading && readingsToRender && readingsToRender.map((reading, index) => {
                        const readingId = `usccb-${index}`;
                        const isActive = activeChapterId === readingId;
                        const isExpanded = expandedSections[readingId];
                        const isCompleted = completedItems.includes(readingId);

                        if (!hasWords(reading.text)) return (
                            <MissingText
                                key={index}
                                name={[normalizeReadingTitle(reading.title), reading.citation && formatCitation(reading.citation, language)].filter(Boolean).join(' · ')}
                                message={missingReading}
                                onRetry={() => fetchReadings(currentDate)}
                            />
                        );

                        return (
                            <section key={index} className="reading-section-sacred fade-in">
                                <div className="section-header-sacred">
                                    <h2 className="section-title-sacred">{normalizeReadingTitle(reading.title)}</h2>
                                    <button
                                        className={`section-play-btn-small ${currentlyPlayingId === readingId ? 'active' : ''}`}
                                        onClick={(e) => handlePlayContent(e, readingId, normalizeReadingTitle(reading.title), reading.text, reading.citation)}
                                        aria-label={currentlyPlayingId === readingId ? (language === 'es' ? 'Detener' : 'Stop') : (language === 'es' ? 'Reproducir' : 'Play')}
                                    >
                                        {currentlyPlayingId === readingId ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: '2px' }} />}
                                    </button>
                                </div>

                                <div
                                    className={`reading-card-sacred ${isActive ? 'active-playing-card' : ''}`}
                                    onClick={() => toggleSection(readingId)}
                                >
                                    <div className="card-summary-row">
                                        <div className="card-left">
                                            <button
                                                onClick={(e) => handlePlayContent(e, readingId, normalizeReadingTitle(reading.title), reading.text, reading.citation)}
                                                className="icon-btn-ghost"
                                                style={{ width: '32px', height: '32px', color: 'var(--color-primary)' }}
                                            >
                                                {currentlyPlayingId === readingId ? (
                                                    <Square size={18} fill="currentColor" />
                                                ) : (
                                                    <Play size={18} fill="currentColor" />
                                                )}
                                            </button>

                                            <span className="chapter-label" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                {reading.citation
                                                    ? formatCitation(reading.citation, language)
                                                    : (language === 'es' ? 'Lectura' : 'Reading')}
                                                {isCompleted && (
                                                    <CheckCircle size={14} color="#22c55e" />
                                                )}
                                            </span>
                                        </div>
                                        <ChevronDown
                                            size={20}
                                            className={`expand-chevron ${isExpanded || isActive ? 'expanded' : ''}`}
                                        />
                                    </div>

                                    {(isExpanded || isActive) && (
                                        <div
                                            className="card-content-expanded"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            {renderReadingText(reading.text, readingId)}

                                            {data?.v2?.readings[index]?.alternatives.map(({ citation, text }, i) => (
                                                <details key={i} className="other-reading">
                                                    <summary>{[language === 'es' ? 'O bien' : 'Or', citation && formatCitation(citation, language)].filter(Boolean).join(': ')}</summary>
                                                    {renderReadingText(text, `${readingId}-or-${i}`)}
                                                </details>
                                            ))}

                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
                                                {aiEnabled && (
                                                    <button
                                                        className="ai-guide-btn"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const titleWithCitation = reading.citation
                                                                ? `${normalizeReadingTitle(reading.title)} (${reading.citation.replace(/,/g, ', ')})`
                                                                : normalizeReadingTitle(reading.title);
                                                            handleOpenAI(e, titleWithCitation, reading.text);
                                                        }}
                                                        style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid rgba(212, 175, 55, 0.4)', borderRadius: '20px', background: 'rgba(212, 175, 55, 0.1)', color: '#d4af37', width: '100%' }}
                                                    >
                                                        <Sparkles size={16} />
                                                        {language === 'es' ? 'Preguntar a la IA sobre esta lectura' : 'Ask AI about this reading'}
                                                    </button>
                                                )}

                                                {!isCompleted && (
                                                    <button
                                                        className="mark-read-btn"
                                                        onClick={(e) => { e.stopPropagation(); markSectionComplete(readingId); }}
                                                        aria-label={language === 'es' ? 'Marcar como leído' : 'Mark as read'}
                                                    >
                                                        <CheckCircle size={15} />
                                                        {language === 'es' ? 'Marcar como leído' : 'Mark as Read'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </section>
                        );
                    })}

                    {/* Reflection Appended to the end */}
                    {!loading && reflection && (
                        <section className="reading-section-sacred fade-in">
                            <div className="section-header-sacred">
                                <h2 className="section-title-sacred">{reflection.title}</h2>
                                <button
                                    className={`section-play-btn-small ${currentlyPlayingId === 'reflection' ? 'active' : ''}`}
                                    onClick={(e) => handlePlayContent(e, 'reflection', reflection.title, reflection.content)}
                                    aria-label={currentlyPlayingId === 'reflection' ? (language === 'es' ? 'Detener' : 'Stop') : (language === 'es' ? 'Reproducir' : 'Play')}
                                >
                                    {currentlyPlayingId === 'reflection' ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: '2px' }} />}
                                </button>
                            </div>

                            <div
                                className={`reading-card-sacred ${activeChapterId === 'reflection' ? 'active-playing-card' : ''}`}
                                onClick={() => toggleSection('reflection')}
                            >
                                <div className="card-summary-row">
                                    <div className="card-left">
                                        <button
                                            onClick={(e) => handlePlayContent(e, 'reflection', reflection.title, reflection.content)}
                                            className="icon-btn-ghost"
                                            style={{ width: '32px', height: '32px', color: 'var(--color-primary)' }}
                                        >
                                            {currentlyPlayingId === 'reflection' ? (
                                                <Square size={18} fill="currentColor" />
                                            ) : (
                                                <Play size={18} fill="currentColor" />
                                            )}
                                        </button>

                                        <span className="chapter-label" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            {reflection.title}
                                            {completedItems.includes('reflection') && (
                                                <CheckCircle size={14} color="#22c55e" />
                                            )}
                                        </span>
                                    </div>
                                    <ChevronDown
                                        size={20}
                                        className={`expand-chevron ${expandedSections['reflection'] || activeChapterId === 'reflection' ? 'expanded' : ''}`}
                                    />
                                </div>

                                {(expandedSections['reflection'] || activeChapterId === 'reflection') && (
                                    <div
                                        className="card-content-expanded"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {renderReadingText(reflection.content, 'reflection')}

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
                                            {aiEnabled && (
                                                <button
                                                    className="ai-guide-btn"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleOpenAI(e, reflection.title, reflection.content, 'Words of the Pope');
                                                    }}
                                                    style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid rgba(212, 175, 55, 0.4)', borderRadius: '20px', background: 'rgba(212, 175, 55, 0.1)', color: '#d4af37', width: '100%' }}
                                                >
                                                    <Sparkles size={16} />
                                                    {language === 'es' ? 'Preguntar a la IA sobre esta reflexión' : 'Ask AI about this reflection'}
                                                </button>
                                            )}

                                            {!completedItems.includes('reflection') && (
                                                <button
                                                    className="mark-read-btn"
                                                    onClick={(e) => { e.stopPropagation(); markSectionComplete('reflection'); }}
                                                    aria-label={language === 'es' ? 'Marcar reflexión como leída' : 'Mark reflection as read'}
                                                >
                                                    <CheckCircle size={15} />
                                                    {language === 'es' ? 'Marcar como leído' : 'Mark as Read'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* Mark All Complete Button */}
                    {!loading && readingsToRender && readingsToRender.length > 0 && (() => {
                        const allIds = [
                            ...readingsToRender.map((_, i) => `usccb-${i}`),
                            ...(reflection ? ['reflection'] : [])
                        ];
                        const allDone = allIds.every(id => completedItems.includes(id));
                        return (
                            <div className="mark-all-complete-row">
                                <button
                                    className="mark-all-complete-btn"
                                    onClick={allDone ? undefined : isSomethingMissing ? () => setIsAskingToMark(true) : markAllComplete}
                                    disabled={allDone}
                                    aria-label={allDone
                                        ? (language === 'es' ? 'Completado' : 'Completed')
                                        : (language === 'es' ? 'Marcar todo como completado' : 'Mark all as complete')}
                                >
                                    <CheckCircle size={16} />
                                    {allDone
                                        ? (language === 'es' ? 'Completado' : 'Completed')
                                        : (language === 'es' ? 'Marcar como Completado' : 'Mark as Complete')}
                                </button>
                            </div>
                        );
                    })()}

                    {/* Footer Source and Settings */}
                    {!loading && readingsToRender && readingsToRender.length > 0 && (
                        <>
                            <div className="flourish-container">
                                <div className="flourish-line" style={{ backgroundColor: liturgicalColor }}></div>
                                <div className="flourish-text" style={{ color: liturgicalColor }}>
                                    {language === 'es' ? 'Amén' : 'Amen'}
                                </div>
                                <div className="flourish-line" style={{ backgroundColor: liturgicalColor }}></div>
                            </div>

                            <div className="footer-scrollable">
                                <div className="source-container-sacred">
                                    <div className="source-row" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', gap: '12px' }}>
                                            <a
                                                href={source.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="source-link-sacred"
                                            >
                                                <span>{language === 'es' ? 'Fuente' : 'Source'}: {source.name}</span>
                                            </a>
                                            {reflection && (
                                                <a
                                                    href={language === 'es' ? "https://www.vaticannews.va/es/evangelio-de-hoy.html" : "https://www.vaticannews.va/en/word-of-the-day.html"}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="source-link-sacred"
                                                >
                                                    <span>Vatican News</span>
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    {source.copyright && <p className="source-details-text">{source.copyright}</p>}
                                </div>
                            </div>
                        </>
                    )}
                </main>

                <MarkByHand isOpen={isAskingToMark} onMark={markAllComplete} onClose={() => setIsAskingToMark(false)} />

                <AITopicSelectionModal
                    isOpen={isAITopicModalOpen}
                    onClose={() => setIsAITopicModalOpen(false)}
                    options={isAITopicModalOpen ? getAITopics() : []}
                    onSelect={handleSelectAITopic}
                    onOpenChat={handleOpenGlobalChat}
                    onOpenSaved={handleOpenGlobalSaved}
                    language={language}
                />

                <SettingsModal
                    isOpen={showSettings}
                    onClose={() => setShowSettings(false)}
                />

                <AIModal
                    isOpen={isAIModalOpen}
                    onClose={() => setIsAIModalOpen(false)}
                    contextStr={aiContextText}
                    topicName={aiTopicName}
                    source={aiSource}
                    language={language}
                    startTab={aiStartTab}
                />
            </div>
        </div>
    );
}



