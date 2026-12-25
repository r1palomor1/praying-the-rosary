import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useDataVersion } from '../data-safety/dataEvents';
import type { Language } from '../types';
import { getDailyReadingChunks } from '../utils/bibleParser';
import { fetchJson } from '../utils/fetchJson';
import { getLiturgicalColorHex } from '../utils/liturgicalCalendar';
import { useLiturgicalDay } from './useLiturgicalDay';
import { useTextOnDemand } from './useTextOnDemand';

// ─── Module-level state (survives React component lifecycle / navigation) ────
let _isPlaying = false;
let _playVersion = 0;
let _activeReadingId: string | null = null;
let _activeChunkIndex: number | null = null;

/** True if Daily Readings audio is active anywhere in the app. */
export const getDailyReadingsPlaying = () => _isPlaying;

export const getDailyReadingsActiveId = () => _activeReadingId;

export const getDailyReadingsActiveChunkIndex = () => _activeChunkIndex;

/**
 * Kill any in-flight Daily Readings audio (hook closures + ttsManager).
 * Safe to call from any component/screen.
 */
export const killDailyReadingsPlayback = () => {
    _playVersion++;
    _isPlaying = false;
    _activeReadingId = null;
    _activeChunkIndex = null;
    window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
    window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
    window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
};

if (typeof window !== 'undefined') {
    window.addEventListener('dailyReading:playState', (e: Event) => {
        const detail = (e as CustomEvent).detail;
        _isPlaying = detail.playing;
        if (detail.playing) {
            _activeReadingId = detail.id || detail.type || 'all';
        } else {
            _activeReadingId = null;
            _activeChunkIndex = null;
        }
    });
    window.addEventListener('dailyReading:readingActive', (e: Event) => {
        _activeReadingId = (e as CustomEvent).detail.id;
    });
    window.addEventListener('dailyReading:chunkActive', (e: Event) => {
        const detail = (e as CustomEvent).detail;
        _activeReadingId = detail.readingId;
        _activeChunkIndex = detail.chunkIndex;
    });
}
// ─────────────────────────────────────────────────────────────────────────────

interface Reading {
    title: string;
    citation?: string;
    text: string;
}

interface DailyReflection {
    title: string;
    content: string;
    date: string;
}

interface ReadingsOfDay {
    title: string;
    readings: Reading[];
    reflection: DailyReflection | null;
    /** The reflection could not be loaded; the readings are played without it. */
    isReflectionMissing: boolean;
}

const NO_READINGS: Reading[] = [];
const TIME_LIMIT_MS = 20_000;

/** `date` is YYYY-MM-DD. Fails when there are no readings. */
async function loadReadingsOfDay(api: string, date: string, language: Language): Promise<ReadingsOfDay> {
    const [year, month, day] = date.split('-');
    const { title = '', readings } = await fetchJson<{ title?: string; readings?: Reading[] }>(`${api}/readings?date=${month}${day}${year.slice(-2)}&lang=${language}`, TIME_LIMIT_MS);
    if (!readings?.length) throw new Error('There are no readings for this day');
    try {
        const { reflection } = await fetchJson<{ reflection: DailyReflection | null }>(`${api}/vatican-reflection?date=${date}&lang=${language}`, TIME_LIMIT_MS);
        return { title, readings, reflection: reflection ?? null, isReflectionMissing: false };
    } catch (error) {
        console.warn('The reflection could not be loaded:', error);
        return { title, readings, reflection: null, isReflectionMissing: true };
    }
}

interface UseDailyReadingsPlaybackOptions {
    onComplete?: () => void;
}

export function useDailyReadingsPlayback(
    currentDate: Date,
    options: UseDailyReadingsPlaybackOptions = {}
) {
    const { language, playAudio, stopAudio } = useApp();
    const { onComplete } = options;

    // Stabilize the date - convert to string for comparison (use local time, not UTC)
    const dateString = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
        const day = String(currentDate.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }, [currentDate]);

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentSubtitle, setCurrentSubtitle] = useState<string | null>(null);
    const liturgicalColor = getLiturgicalColorHex(useLiturgicalDay(dateString, language).celebrations[0].colour);

    // Sync local isPlaying state with the global playState event bus
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            setIsPlaying(detail.playing);
        };
        window.addEventListener('dailyReading:playState', handler);
        return () => window.removeEventListener('dailyReading:playState', handler);
    }, []);

    // Initialize completedIds from localStorage
    const [completedIds, setCompletedIds] = useState<string[]>(() => {
        const saved = localStorage.getItem(`dailyReadings_completed_${dateString}`);
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch {
                return [];
            }
        }
        return [];
    });

    const isPlayingRef = useRef(false);
    const playbackIdRef = useRef(0);

    const API_BASE = import.meta.env.DEV ? 'https://praying-the-rosary.vercel.app' : '';

    const blessingText = language === 'es'
        ? 'La lectura se ha completado. Que Dios te bendiga por tu fiel devoción.'
        : 'The reading is now complete. May God bless you for your faithful devotion.';

    // Reload completedIds when date changes or stored data was changed, and listen for external completions
    const storedVersion = useDataVersion(['readings']);
    useEffect(() => {
        const saved = localStorage.getItem(`dailyReadings_completed_${dateString}`);
        if (saved) {
            try {
                setCompletedIds(JSON.parse(saved));
            } catch {
                setCompletedIds([]);
            }
        } else {
            setCompletedIds([]);
        }

        const handleReadingComplete = (e: Event) => {
            const id = (e as CustomEvent).detail.id as string;
            setCompletedIds(prev => prev.includes(id) ? prev : [...prev, id]);
        };
        window.addEventListener('dailyReading:readingComplete', handleReadingComplete);
        return () => window.removeEventListener('dailyReading:readingComplete', handleReadingComplete);
    }, [dateString, storedVersion]);

    // The text itself. Home shows how far a day is once it was begun, and that takes the text; otherwise it waits for a tap.
    const isStarted = completedIds.length > 0 || Object.keys(localStorage).some((key) => key.startsWith(`dailyReadings_chunk_progress_${dateString}_`));
    const { text, isLoading, getText, stopLoading } = useTextOnDemand(
        `readings|${dateString}|${language}`,
        () => loadReadingsOfDay(`${API_BASE}/api`, dateString, language),
        (loaded) => !loaded.isReflectionMissing,
        isStarted,
    );
    const readings = text?.readings ?? NO_READINGS;
    const reflection = text?.reflection ?? null;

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

    const getReadingChunkProgress = useCallback((readingId: string): number => {
        const val = localStorage.getItem(`dailyReadings_chunk_progress_${dateString}_${readingId}`);
        return val ? parseInt(val, 10) : -1;
    }, [dateString]);

    const saveReadingChunkProgress = useCallback((readingId: string, chunkIndex: number) => {
        localStorage.setItem(`dailyReadings_chunk_progress_${dateString}_${readingId}`, chunkIndex.toString());
    }, [dateString]);

    const clearReadingChunkProgress = useCallback((readingId: string) => {
        localStorage.removeItem(`dailyReadings_chunk_progress_${dateString}_${readingId}`);
    }, [dateString]);

    const start = ({ readings, reflection, title }: ReadingsOfDay) => {
        if (isPlayingRef.current || readings.length === 0) return;

        // Increment module-level version — invalidates any orphaned closures from previous session
        _playVersion++;
        const capturedVersion = _playVersion;

        _isPlaying = true;
        window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: true } }));

        // Check if all readings are already complete
        const allReadingIds = readings.map((_, i) => `usccb-${i}`);
        const allIds = reflection ? [...allReadingIds, 'reflection'] : allReadingIds;
        const allComplete = allIds.length > 0 && allIds.every(id => completedIds.includes(id));

        // If all readings are complete, allow a full replay by bypassing the skip check.

        playbackIdRef.current++;
        const currentPlaybackId = playbackIdRef.current;
        isPlayingRef.current = true;
        setIsPlaying(true);

        const segments: any[] = [];

        // Determine if we should skip intro (if we are resuming any reading)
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

        // Add title
        if (title && !skipDayIntro) {
            segments.push({
                text: title,
                pause: 1000,
                subtitle: title,
                onStart: () => {
                    _activeReadingId = null;
                    _activeChunkIndex = null;
                    window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                    window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
                }
            });
        }

        // Add readings (skip completed unless we are replaying all)
        readings.forEach((reading, readingIndex) => {
            const id = `usccb-${readingIndex}`;
            if (!allComplete && completedIds.includes(id)) return; // Skip if already completed

            const normTitle = normalizeReadingTitle(reading.title);
            const savedProgress = getReadingChunkProgress(id);
            const skipHeaders = savedProgress >= 0;

            if (!skipHeaders) {
                segments.push({
                    text: normTitle,
                    pause: 800,
                    readingId: id,
                    subtitle: `${normTitle}: ${reading.citation}`,
                    onStart: () => {
                        _activeReadingId = id;
                        _activeChunkIndex = null;
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: null } }));
                    }
                });
            }

            const chunks = getDailyReadingChunks(reading.text, language);
            chunks.forEach((chunk, chunkIndex) => {
                if (savedProgress >= 0 && chunkIndex <= savedProgress) {
                    return;
                }

                const isLast = chunkIndex === chunks.length - 1;
                segments.push({
                    text: chunk,
                    readingId: id,
                    pause: isLast ? 1500 : 300,
                    onStart: () => {
                        _activeReadingId = id;
                        _activeChunkIndex = chunkIndex;
                        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex } }));
                        
                        if (isLast) {
                            clearReadingChunkProgress(id);
                        } else {
                            saveReadingChunkProgress(id, chunkIndex);
                        }
                    },
                    onComplete: isLast ? () => {
                        const saved = localStorage.getItem(`dailyReadings_completed_${dateString}`);
                        const prev = saved ? JSON.parse(saved) : [];
                        if (prev.includes(id)) return;
                        const updated = [...prev, id];
                        localStorage.setItem(`dailyReadings_completed_${dateString}`, JSON.stringify(updated));
                        setCompletedIds(updated);

                        // Notify DailyReadingsScreen to show checkmark
                        window.dispatchEvent(new CustomEvent('dailyReading:readingComplete', { detail: { id } }));
                    } : undefined
                });
            });
        });

        // Add reflection (skip if completed unless we are replaying all)
        if (reflection) {
            const id = 'reflection';
            if (allComplete || !completedIds.includes(id)) {
                const savedProgress = getReadingChunkProgress(id);
                const skipHeaders = savedProgress >= 0;

                if (!skipHeaders) {
                    // Tag the title segment with readingId so DailyReadingsScreen can highlight
                    segments.push({
                        text: reflection.title,
                        pause: 800,
                        readingId: id,
                        subtitle: reflection.title,
                        onStart: () => {
                            _activeReadingId = id;
                            _activeChunkIndex = null;
                            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex: null } }));
                        }
                    });
                }

                const chunks = getDailyReadingChunks(reflection.content, language);
                chunks.forEach((chunk, chunkIndex) => {
                    if (savedProgress >= 0 && chunkIndex <= savedProgress) {
                        return;
                    }

                    const isLast = chunkIndex === chunks.length - 1;
                    segments.push({
                        text: chunk,
                        readingId: id,
                        pause: 300,
                        onStart: () => {
                            _activeReadingId = id;
                            _activeChunkIndex = chunkIndex;
                            window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id } }));
                            window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: id, chunkIndex } }));
                            
                            if (isLast) {
                                clearReadingChunkProgress(id);
                            } else {
                                saveReadingChunkProgress(id, chunkIndex);
                            }
                        },
                        onComplete: isLast ? () => {
                            const saved = localStorage.getItem(`dailyReadings_completed_${dateString}`);
                            const prev = saved ? JSON.parse(saved) : [];
                            if (prev.includes(id)) return;
                            const updated = [...prev, id];
                            localStorage.setItem(`dailyReadings_completed_${dateString}`, JSON.stringify(updated));
                            setCompletedIds(updated);

                            // Notify DailyReadingsScreen to show checkmark
                            window.dispatchEvent(new CustomEvent('dailyReading:readingComplete', { detail: { id } }));
                        } : undefined
                    });
                });
            }
        }

        // Add blessing
        segments.push({
            text: blessingText,
            pause: 1000,
            subtitle: blessingText,
            onStart: () => {
                _activeReadingId = null;
                _activeChunkIndex = null;
                window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
            }
        });

        // Play sequence
        const playNext = (index: number) => {
            if (playbackIdRef.current !== currentPlaybackId) return;
            if (!isPlayingRef.current) return;
            if (_playVersion !== capturedVersion) return; // Killed externally (e.g. Play All took over)

            if (index >= segments.length) {
                setIsPlaying(false);
                isPlayingRef.current = false;
                _isPlaying = false;
                _activeReadingId = null;
                _activeChunkIndex = null;
                setCurrentSubtitle(null);
                window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
                window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
                window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
                onComplete?.();
                return;
            }

            const segment = segments[index];
            if (segment.onStart) {
                segment.onStart();
            }
            if (segment.subtitle) {
                setCurrentSubtitle(segment.subtitle);
            }
            playAudio(segment.text, () => {
                if (playbackIdRef.current !== currentPlaybackId) return;
                if (!isPlayingRef.current) return;
                if (segment.onComplete) segment.onComplete();
                setTimeout(() => playNext(index + 1), segment.pause || 500);
            }, { owner: 'readings', onLost: killDailyReadingsPlayback });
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
        _playVersion++;          // Invalidate all in-flight closures
        _isPlaying = false;
        playbackIdRef.current++;
        isPlayingRef.current = false;
        setCurrentSubtitle(null);
        setIsPlaying(false);
        stopAudio('readings');
        _activeReadingId = null;
        _activeChunkIndex = null;
        window.dispatchEvent(new CustomEvent('dailyReading:playState', { detail: { playing: false } }));
        window.dispatchEvent(new CustomEvent('dailyReading:readingActive', { detail: { id: null } }));
        window.dispatchEvent(new CustomEvent('dailyReading:chunkActive', { detail: { readingId: null, chunkIndex: null } }));
    }, [stopAudio]);

    // Calculate granular chunk-level progress percentage
    let totalChunksCount = 0;
    let completedChunksCount = 0;
    const hasData = readings.length > 0;

    const allReadingIds = readings.map((_, i) => `usccb-${i}`);
    const allIds = reflection ? [...allReadingIds, 'reflection'] : allReadingIds;
    const isComplete = hasData && allIds.every(id => completedIds.includes(id));

    if (hasData) {
        readings.forEach((reading, index) => {
            const id = `usccb-${index}`;
            const chunks = getDailyReadingChunks(reading.text, language);
            const numChunks = chunks.length;
            totalChunksCount += numChunks;

            if (completedIds.includes(id)) {
                completedChunksCount += numChunks;
            } else {
                const savedProgress = getReadingChunkProgress(id);
                if (savedProgress >= 0) {
                    completedChunksCount += Math.min(savedProgress + 1, numChunks);
                }
            }
        });

        if (reflection) {
            const id = 'reflection';
            const chunks = getDailyReadingChunks(reflection.content, language);
            const numChunks = chunks.length;
            totalChunksCount += numChunks;

            if (completedIds.includes(id)) {
                completedChunksCount += numChunks;
            } else {
                const savedProgress = getReadingChunkProgress(id);
                if (savedProgress >= 0) {
                    completedChunksCount += Math.min(savedProgress + 1, numChunks);
                }
            }
        }
    }

    let progressPercentage = totalChunksCount > 0 ? (completedChunksCount / totalChunksCount) * 100 : 0;
    if (isComplete) {
        progressPercentage = 100;
    }

    return {
        isPlaying,
        currentSubtitle,
        play,
        stop,
        isLoading,
        stopLoading,
        liturgicalColor,
        isComplete,
        progressPercentage
    };
}
