import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useBibleProgress } from './useBibleProgress';
import biblePlan from '../data/bibleInYearPlan.json';
import type { Language } from '../types';
import { parseBibleChapters, getChapterChunks, type Reading, type Chapter } from '../utils/bibleParser';
import { localISODate } from '../utils/dates';
import { fetchJson } from '../utils/fetchJson';
import { getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { useLiturgicalDay } from './useLiturgicalDay';
import { useTextOnDemand } from './useTextOnDemand';

// ─── Module-level state (survives React component lifecycle / navigation) ────
let _isPlaying = false;
let _playVersion = 0;
let _currentlyPlayingId: string | null = null;
let _activeChapterId: string | null = null;
let _activeChapterTitle: string | null = null;
let _activeChunkIndex: number | null = null;

/** True if Bible audio is active anywhere in the app. */
export const getBiblePlaying = () => _isPlaying;
export const getBiblePlayingId = () => _currentlyPlayingId;
export const getBibleActiveChapterId = () => _activeChapterId;
export const getBibleActiveChapterTitle = () => _activeChapterTitle;
export const getBibleActiveChunkIndex = () => _activeChunkIndex;

/**
 * Kill any in-flight Bible hook audio.
 * Safe to call from any component/screen.
 */
export const killBiblePlayback = () => {
    _playVersion++;
    _isPlaying = false;
    _currentlyPlayingId = null;
    _activeChapterId = null;
    _activeChapterTitle = null;
    _activeChunkIndex = null;
    window.dispatchEvent(new CustomEvent('bible:playState', { detail: { playing: false } }));
    window.dispatchEvent(new CustomEvent('bible:chapterActive', { detail: { id: null } }));
    window.dispatchEvent(new CustomEvent('bible:chunkActive', { detail: { chapterTitle: null, chunkIndex: null } }));
};

if (typeof window !== 'undefined') {
    window.addEventListener('bible:playState', (e: Event) => {
        const detail = (e as CustomEvent).detail;
        _isPlaying = detail.playing;
        if (detail.playing) {
            _currentlyPlayingId = detail.id || detail.type || 'all';
        } else {
            _currentlyPlayingId = null;
            _activeChapterId = null;
            _activeChapterTitle = null;
            _activeChunkIndex = null;
        }
    });
    window.addEventListener('bible:chapterActive', (e: Event) => {
        _activeChapterId = (e as CustomEvent).detail.id;
    });
    window.addEventListener('bible:chunkActive', (e: Event) => {
        const detail = (e as CustomEvent).detail;
        _activeChapterTitle = detail.chapterTitle;
        _activeChunkIndex = detail.chunkIndex;
    });
}
// ─────────────────────────────────────────────────────────────────────────────

interface BibleDay {
    day: number;
    period: string;
    first_reading: string;
    second_reading: string | null;
    psalm_proverbs: string;
}

// Removed internal Reading and Chapter interfaces from here

interface BibleReading extends Reading {
    /** It could not be loaded, and its text says so. */
    isMissing: boolean;
}

const NO_READINGS: BibleReading[] = [];
const TIME_LIMIT_MS = 20_000;

/** Fails when nothing could be loaded. When only a part is missing, the rest can still be read. */
async function loadBibleDay(
    api: string, day: BibleDay | undefined, language: Language, titles: { firstReading: string; secondReading: string; psalmProverbs: string },
): Promise<BibleReading[]> {
    if (!day) throw new Error('The plan has no such day');
    const loadOne = async (citation: string, title: string): Promise<BibleReading> => {
        try {
            const { text } = await fetchJson<{ text?: string }>(`${api}/bible?citation=${encodeURIComponent(citation)}&lang=${language}&v=layout_v3`, TIME_LIMIT_MS);
            return { title, citation, text: text || '', isMissing: false };
        } catch (error) {
            console.warn(`${citation} could not be loaded:`, error);
            return { title, citation, text: `📖 ${citation}\n\n[Error]`, isMissing: true };
        }
    };
    const readings = await Promise.all([
        loadOne(day.first_reading, titles.firstReading),
        ...(day.second_reading ? [loadOne(day.second_reading, titles.secondReading)] : []),
        loadOne(day.psalm_proverbs, titles.psalmProverbs),
    ]);
    if (readings.every((reading) => reading.isMissing)) throw new Error('Nothing of this day could be loaded');
    return readings;
}

interface UseBiblePlaybackOptions {
    onComplete?: () => void;
}

export function useBiblePlayback(
    currentDay: number,
    options: UseBiblePlaybackOptions = {}
) {
    const { language, playAudio, stopAudio } = useApp();
    const { onComplete } = options;
    const { 
        markChapterComplete, 
        isChapterComplete, 
        isDayComplete, 
        isDayStarted,
        markDayComplete,
        getChapterChunkProgress,
        saveChapterChunkProgress
    } = useBibleProgress();

    const [isPlaying, setIsPlaying] = useState(false);

    // Something else began to speak, or the reading was stopped on another screen
    useEffect(() => {
        const handler = (e: Event) => {
            if ((e as CustomEvent).detail.playing) return;
            setIsPlaying(false);
            isPlayingRef.current = false;
            setCurrentSubtitle(null);
        };
        window.addEventListener('bible:playState', handler);
        return () => window.removeEventListener('bible:playState', handler);
    }, []);
    const [currentSubtitle, setCurrentSubtitle] = useState<string | null>(null);
    const liturgicalColor = getLiturgicalColorHex(useLiturgicalDay(localISODate(), language).celebrations[0].colour);

    const isPlayingRef = useRef(false);
    const playbackIdRef = useRef(0);

    const API_BASE = import.meta.env.DEV ? 'https://praying-the-rosary.vercel.app' : '';

    const blessingText = useMemo(() => language === 'es'
        ? 'La lectura del día se ha completado. Que Dios te bendiga por tu fiel devoción a su palabra.'
        : 'The reading for the day is now complete. May God bless you for your faithful devotion to his word.', [language]);

    const t = useMemo(() => language === 'es'
        ? { day: 'Día', phase: 'Etapa', firstReading: 'Primera Lectura', secondReading: 'Segunda Lectura', psalmProverbs: 'Salmo o Proverbio' }
        : { day: 'Day', phase: 'Phase', firstReading: 'First Reading', secondReading: 'Second Reading', psalmProverbs: 'Psalm or Proverbs' }, [language]);

    const translatePeriod = useCallback((period: string): string => {
        if (language === 'es') {
            const periodMap: Record<string, string> = {
                'Early World': 'El Mundo Antiguo',
                'Patriarchs': 'Los Patriarcas',
                'Egypt and Exodus': 'Egipto y el Éxodo',
                'Desert Wanderings': 'Las Peregrinaciones por el Desierto',
                'Conquest and Judges': 'La Conquista y los Jueces',
                'Royal Kingdom': 'El Reino Real',
                'Divided Kingdom': 'El Reino Dividido',
                'Exile': 'El Exilio',
                'Return': 'El Retorno',
                'Maccabean Revolt': 'La Revuelta Macabea',
                'Messianic Checkpoint': 'Control Mesiánico',
                'Messianic Fulfillment': 'El Cumplimiento Mesiánico',
                'The Church': 'La Iglesia'
            };
            return periodMap[period] || period;
        }
        return period;
    }, [language]);

    // The text itself. Home shows how far a day is once it was begun, and that takes the text; otherwise it waits for a tap.
    const dayData: BibleDay | undefined = biblePlan.find((d: BibleDay) => d.day === currentDay);
    const { text, isLoading, getText, stopLoading } = useTextOnDemand(
        `bible|${currentDay}|${language}`,
        () => loadBibleDay(`${API_BASE}/api`, dayData, language, t),
        (loaded) => !loaded.some((reading) => reading.isMissing),
        dayData !== undefined && isDayStarted(currentDay),
    );
    const readings = text ?? NO_READINGS;

    // Wake Lock: Keep screen on during playback
    useEffect(() => {
        let wakeLock: any = null;

        const requestWakeLock = async () => {
            if ('wakeLock' in navigator) {
                try {
                    // @ts-ignore - Navigator type might not include wakeLock yet
                    wakeLock = await navigator.wakeLock.request('screen');
                } catch (err) {
                    console.log('Wake Lock denied/error:', err);
                }
            }
        };

        if (isPlaying) {
            requestWakeLock();
        }

        return () => {
            if (wakeLock) {
                wakeLock.release().catch(console.error);
                wakeLock = null;
            }
        };
    }, [isPlaying]);

    // Replaced chunkText and parseChapters with imported unifed versions

    const start = (readings: BibleReading[]) => {
        if (isPlayingRef.current || readings.length === 0) return;

        // Increment module-level version — invalidates any orphaned closures
        _playVersion++;
        const capturedVersion = _playVersion;

        _isPlaying = true;
        window.dispatchEvent(new CustomEvent('bible:playState', { detail: { playing: true, type: 'all', id: 'all' } }));
        setCurrentSubtitle(null); // Reset subtitle on start

        // Parse all chapters to check completion
        const allChapters: Chapter[] = [];
        readings.forEach(reading => {
            const chapters = parseBibleChapters(reading);
            allChapters.push(...chapters);
        });

        // Check if all chapters are complete
        const allComplete = allChapters.length > 0 && allChapters.every(ch =>
            isChapterComplete(currentDay, ch.title)
        );

        // If everything is complete, allow a full replay by bypassing the skip check.

        playbackIdRef.current++;
        const currentPlaybackId = playbackIdRef.current;
        isPlayingRef.current = true;
        setIsPlaying(true);

        const segments: any[] = [];

        // Check if we are starting clean or resuming mid-chapter
        let skipDayIntro = false;
        let isFirstReading = true;

        readings.forEach(reading => {
            const chapters = parseBibleChapters(reading);
            const chaptersToPlay = allComplete ? chapters : chapters.filter(c => !isChapterComplete(currentDay, c.title));
            if (chaptersToPlay.length > 0) {
                if (isFirstReading) {
                    const firstChapter = chaptersToPlay[0];
                    const savedProgress = getChapterChunkProgress(currentDay, firstChapter.title);
                    if (savedProgress >= 0) {
                        skipDayIntro = true;
                    }
                    isFirstReading = false;
                }
            }
        });

        // Add intro
        if (dayData && !skipDayIntro) {
            const periodString = translatePeriod(dayData.period);
            const introText = `${t.day} ${currentDay}. ${t.phase}: ${periodString}.`;
            segments.push({ text: introText, pause: 800, subtitle: `${t.day} ${currentDay} • ${periodString}` });
        }

        // Process each reading
        readings.forEach(reading => {
            const chapters = parseBibleChapters(reading);

            // Check if all chapters in this reading are complete
            const allChaptersComplete = chapters.every(ch => isChapterComplete(currentDay, ch.title));
            if (!allComplete && allChaptersComplete) return; // Skip entire reading if all chapters done unless replaying

            const firstChapter = chapters[0];
            const firstChapterProgress = firstChapter ? getChapterChunkProgress(currentDay, firstChapter.title) : -1;
            const skipHeaders = firstChapterProgress >= 0;

            if (!skipHeaders) {
                // Reading title (only if reading has incomplete chapters)
                let cleanTitle = reading.title.replace(/\//g, ' ').replace(/(Chapter|Capítulo)\s*/gi, '').trim();
                cleanTitle = cleanTitle.replace(/([a-zA-Z])\s+(\d)/, '$1, $2');
                segments.push({ text: cleanTitle, pause: 500, subtitle: reading.title });
            }

            // Each chapter
            chapters.forEach(chapter => {
                // Skip if already completed unless replaying
                const isComplete = isChapterComplete(currentDay, chapter.title);
                if (!allComplete && isComplete) {
                    return;
                }

                const savedProgress = getChapterChunkProgress(currentDay, chapter.title);
                const isResumingThisChapter = savedProgress >= 0;

                // Chapter title (if different from reading title)
                if (chapter.title !== reading.title && chapter.title !== reading.citation) {
                    if (!isResumingThisChapter) {
                        let chTitle = chapter.title.replace(/(Chapter|Capítulo)\s*/gi, '').trim();
                        chTitle = chTitle.replace(/([a-zA-Z])\s+(\d)/, '$1, $2');

                        if (language === 'en') {
                            chTitle = chTitle.replace(/:(\d+)-(\d+)/, ', verses $1 to $2');
                            chTitle = chTitle.replace(/:(\d+)/, ', verse $1');
                        } else {
                            chTitle = chTitle.replace(/:(\d+)-(\d+)/, ', versículos $1 al $2');
                            chTitle = chTitle.replace(/:(\d+)/, ', versículo $1');
                        }

                        segments.push({
                            text: chTitle,
                            pause: 400,
                            chapterTitle: chapter.title,
                            subtitle: `${reading.title} • ${chapter.title}`
                        });
                    }
                }

                // Chapter text
                const chunks = getChapterChunks(chapter.text);
                chunks.forEach((chunk, index) => {
                    if (savedProgress >= 0 && index <= savedProgress) {
                        return;
                    }

                    const isLast = index === chunks.length - 1;
                    segments.push({
                        text: chunk,
                        pause: isLast ? 800 : 300,
                        chapterTitle: chapter.title,
                        chunkIndex: index,
                        subtitle: `${reading.title} • ${chapter.title}`,
                        onComplete: () => {
                            if (isLast) {
                                markChapterComplete(currentDay, chapter.title);
                            } else {
                                saveChapterChunkProgress(currentDay, chapter.title, index);
                            }
                        }
                    });
                });
            });

            // Pause between readings
            segments.push({ text: ' ', pause: 1000 });
        });

        // Add blessing and mark day complete structural fix here
        segments.push({
            text: blessingText,
            pause: 1000,
            subtitle: blessingText,
            onComplete: () => {
                markDayComplete(currentDay);
            }
        });

        // Play sequence
        const playNext = (index: number) => {
            if (playbackIdRef.current !== currentPlaybackId) return;
            if (!isPlayingRef.current) return;
            if (_playVersion !== capturedVersion) return; // Killed externally

            if (index >= segments.length) {
                setIsPlaying(false);
                isPlayingRef.current = false;
                _isPlaying = false;
                setCurrentSubtitle(null);
                window.dispatchEvent(new CustomEvent('bible:playState', { detail: { playing: false } }));
                window.dispatchEvent(new CustomEvent('bible:chapterActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('bible:chunkActive', { detail: { chapterTitle: null, chunkIndex: null } }));
                onComplete?.();
                return;
            }

            const segment = segments[index];
            if (segment.subtitle) {
                setCurrentSubtitle(segment.subtitle);
            }
            if (segment.chapterTitle) {
                window.dispatchEvent(new CustomEvent('bible:chapterActive', { detail: { id: segment.chapterTitle } }));
            }
            if (segment.chapterTitle && segment.chunkIndex !== undefined) {
                window.dispatchEvent(new CustomEvent('bible:chunkActive', {
                    detail: {
                        chapterTitle: segment.chapterTitle,
                        chunkIndex: segment.chunkIndex
                    }
                }));
            } else {
                window.dispatchEvent(new CustomEvent('bible:chunkActive', {
                    detail: {
                        chapterTitle: null,
                        chunkIndex: null
                    }
                }));
            }

            if (!segment.text.trim()) {
                setTimeout(() => playNext(index + 1), segment.pause || 500);
                return;
            }

            playAudio(segment.text, () => {
                if (playbackIdRef.current !== currentPlaybackId) return;
                if (!isPlayingRef.current) return;
                if (segment.onComplete) segment.onComplete();
                setTimeout(() => playNext(index + 1), segment.pause || 500);
            }, { owner: 'bible', onLost: killBiblePlayback });
        };

        playNext(0);
    };
    // After loading, what is read depends on what is stored then, not at the tap.
    const startRef = useRef(start);
    useEffect(() => { startRef.current = start; });

    /** Loads the text first if it is not there yet. */
    const play = useCallback(async (): Promise<'started' | 'stopped' | 'failed'> => {
        if (isPlayingRef.current) return 'started';
        if (!text) {
            const result = await getText();
            if (result.status !== 'loaded') return result.status;
            startRef.current(result.text);
        } else {
            startRef.current(text);
        }
        return 'started';
    }, [text, getText]);

    const stop = useCallback(() => {
        _playVersion++;
        _isPlaying = false;
        playbackIdRef.current++;
        isPlayingRef.current = false;
        setCurrentSubtitle(null);
        setIsPlaying(false);
        stopAudio('bible');
        _activeChapterTitle = null;
        _activeChunkIndex = null;
        window.dispatchEvent(new CustomEvent('bible:playState', { detail: { playing: false } }));
        window.dispatchEvent(new CustomEvent('bible:chapterActive', { detail: { id: null } }));
        window.dispatchEvent(new CustomEvent('bible:chunkActive', { detail: { chapterTitle: null, chunkIndex: null } }));
    }, [stopAudio]);

    // Parse all chapters to check progress
    const allChapters: Chapter[] = [];
    readings.forEach(reading => {
        const chapters = parseBibleChapters(reading);
        allChapters.push(...chapters);
    });

    // Calculate granular chunk-level progress percentage
    let totalChunksCount = 0;
    let completedChunksCount = 0;

    allChapters.forEach(chapter => {
        const chunks = getChapterChunks(chapter.text);
        const numChunks = chunks.length;
        totalChunksCount += numChunks;

        if (isChapterComplete(currentDay, chapter.title)) {
            completedChunksCount += numChunks;
        } else {
            const savedProgress = getChapterChunkProgress(currentDay, chapter.title);
            if (savedProgress >= 0) {
                completedChunksCount += Math.min(savedProgress + 1, numChunks);
            }
        }
    });

    let progressPercentage = totalChunksCount > 0 ? (completedChunksCount / totalChunksCount) * 100 : 0;
    if (isDayComplete(currentDay)) {
        progressPercentage = 100;
    }

    // Auto-mark day complete removed as it's correctly handled structurally by onComplete now

    return {
        isPlaying,
        currentSubtitle,
        play,
        stop,
        isLoading,
        stopLoading,
        /** The plan has 365 days. After them there is nothing to play. */
        hasText: dayData !== undefined,
        liturgicalColor,
        progressPercentage
    };
}
