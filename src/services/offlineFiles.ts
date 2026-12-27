/**
 * "Download for offline": puts all files of one language on the device, and tells how far it is.
 * It goes on when the settings are closed. Used for the recorded prayers and for the Bible.
 */
import { useSyncExternalStore } from 'react';
import type { Language } from '../types';
import { fetchKept, openStore } from './keptFiles';

export interface OfflineState {
    status: 'unknown' | 'unavailable' | 'incomplete' | 'complete' | 'downloading' | 'failed';
    /** How many of the files are on the device. */
    kept: number;
    total: number;
    /** Of all files of this language together. */
    bytes: number;
}

const AT_ONCE = 6;
const UNKNOWN: OfflineState = { status: 'unknown', kept: 0, total: 0, bytes: 0 };

/** `listFiles` gives null when the list cannot be read now. */
export function createOfflineFiles(store: string, listFiles: (language: Language) => Promise<{ urls: string[]; bytes: number } | null>) {
    let states: Record<Language, OfflineState> = { en: UNKNOWN, es: UNKNOWN };
    const listeners = new Set<() => void>();
    const downloads = new Map<Language, AbortController>();

    function change(language: Language, state: Partial<OfflineState>): void {
        states = { ...states, [language]: { ...states[language], ...state } };
        for (const listener of [...listeners]) listener();
    }

    /** Looks what is on the device now. */
    async function look(language: Language): Promise<void> {
        if (downloads.has(language)) return;
        const [list, cache] = await Promise.all([listFiles(language), openStore(store)]);
        if (downloads.has(language)) return;
        if (!list || !cache) {
            change(language, { status: 'unavailable' });
            return;
        }
        const onDevice = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
        const kept = list.urls.filter((url) => onDevice.has(url)).length;
        if (downloads.has(language)) return;
        change(language, { status: kept === list.urls.length ? 'complete' : 'incomplete', kept, total: list.urls.length, bytes: list.bytes });
    }

    async function download(language: Language): Promise<void> {
        if (downloads.has(language)) return;
        const stop = new AbortController();
        downloads.set(language, stop);
        const { signal } = stop;
        const list = await listFiles(language);
        const urls = [...(list?.urls ?? [])];
        let kept = 0;
        let hasFailed = urls.length === 0;
        change(language, { status: 'downloading', kept, ...(list && { total: urls.length, bytes: list.bytes }) });

        const fetchNext = async (): Promise<void> => {
            for (let url = urls.pop(); url && !signal.aborted && !hasFailed; url = urls.pop()) {
                try {
                    // To the end, so that nothing is counted before it is there
                    await (await fetchKept(store, url, signal)).blob();
                    change(language, { kept: ++kept });
                } catch (error) {
                    if (signal.aborted) return;
                    console.warn('A download stopped:', error);
                    hasFailed = true;
                }
            }
        };
        await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));

        downloads.delete(language);
        // A device that is full uses a file but does not keep it, so look at what is really there
        await look(language);
        if (!signal.aborted && states[language].status !== 'complete') change(language, { status: 'failed' });
    }

    async function remove(language: Language): Promise<void> {
        const [list, cache] = await Promise.all([listFiles(language), openStore(store)]);
        if (list && cache) await Promise.all(list.urls.map((url) => cache.delete(url)));
        await look(language);
    }

    return {
        look,
        download,
        /** What has been downloaded stays. */
        stop: (language: Language) => downloads.get(language)?.abort(),
        remove,
        stateOf: (language: Language) => states[language],
        useStates: (): Record<Language, OfflineState> => useSyncExternalStore((listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }, () => states),
    };
}

export type OfflineFiles = ReturnType<typeof createOfflineFiles>;
