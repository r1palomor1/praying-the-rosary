/**
 * "Download prayers for offline": puts all recordings of one language on the
 * device. It goes on when the settings are closed.
 */
import { useSyncExternalStore } from 'react';
import type { Language } from '../types';
import { fetchSound, loadRecordings, openAudioCache } from './recordings';

export interface OfflineState {
    status: 'unknown' | 'unavailable' | 'incomplete' | 'complete' | 'downloading' | 'failed';
    /** How many of the recordings are on the device. */
    kept: number;
    total: number;
    /** Of all recordings of this language together. */
    bytes: number;
}

const AT_ONCE = 6;

let states: Record<Language, OfflineState> = {
    en: { status: 'unknown', kept: 0, total: 0, bytes: 0 },
    es: { status: 'unknown', kept: 0, total: 0, bytes: 0 },
};
const listeners = new Set<() => void>();
const downloads = new Map<Language, AbortController>();

function change(language: Language, state: Partial<OfflineState>): void {
    states = { ...states, [language]: { ...states[language], ...state } };
    for (const listener of [...listeners]) listener();
}

/** Looks what is on the device now. */
export async function lookAtOfflineAudio(language: Language): Promise<void> {
    if (downloads.has(language)) return;
    const [list, cache] = await Promise.all([loadRecordings(language), openAudioCache()]);
    if (downloads.has(language)) return;
    if (!list || !cache) {
        change(language, { status: 'unavailable' });
        return;
    }
    const onDevice = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
    const kept = [...list.clips.values()].filter(({ url }) => onDevice.has(url)).length;
    if (downloads.has(language)) return;
    change(language, { status: kept === list.clips.size ? 'complete' : 'incomplete', kept, total: list.clips.size, bytes: list.bytes });
}

export async function downloadOfflineAudio(language: Language): Promise<void> {
    if (downloads.has(language)) return;
    const stop = new AbortController();
    downloads.set(language, stop);
    const { signal } = stop;
    const list = await loadRecordings(language);
    const urls = [...(list?.clips.values() ?? [])].map(({ url }) => url);
    let kept = 0;
    let hasFailed = urls.length === 0;
    change(language, { status: 'downloading', kept, ...(list && { total: urls.length, bytes: list.bytes }) });

    const fetchNext = async (): Promise<void> => {
        for (let url = urls.pop(); url && !signal.aborted && !hasFailed; url = urls.pop()) {
            try {
                await fetchSound(url, signal);
                change(language, { kept: ++kept });
            } catch (error) {
                if (signal.aborted) return;
                console.warn('The download of the prayers stopped:', error);
                hasFailed = true;
            }
        }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));

    downloads.delete(language);
    // A device that is full plays a recording but does not keep it, so look at what is really there
    await lookAtOfflineAudio(language);
    if (!signal.aborted && states[language].status !== 'complete') change(language, { status: 'failed' });
}

/** What has been downloaded stays. */
export const stopOfflineDownload = (language: Language) => downloads.get(language)?.abort();

export async function removeOfflineAudio(language: Language): Promise<void> {
    const [list, cache] = await Promise.all([loadRecordings(language), openAudioCache()]);
    if (list && cache) await Promise.all([...list.clips.values()].map(({ url }) => cache.delete(url)));
    await lookAtOfflineAudio(language);
}

export const offlineStateOf = (language: Language) => states[language];

export function useOfflineAudio(): Record<Language, OfflineState> {
    return useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, () => states);
}
