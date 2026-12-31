/**
 * "Download for offline": puts all files of one kind on the device, and tells how far it is.
 * It goes on when the settings are closed. Used for the recorded prayers, the Bible and the voices.
 */
import { useSyncExternalStore } from 'react';
import { fetchKept, openStore } from './keptFiles';

export interface OfflineState {
    status: 'unknown' | 'unavailable' | 'incomplete' | 'complete' | 'downloading' | 'failed';
    /** How much of it is on the device: the number of files, or their bytes when each size is known. */
    kept: number;
    total: number;
    /** Of all its files together. */
    bytes: number;
}

interface FileList {
    urls: string[];
    bytes: number;
    /** Of each file, when they are very different. */
    sizes?: number[];
}

const AT_ONCE = 6;
const UNKNOWN: OfflineState = { status: 'unknown', kept: 0, total: 0, bytes: 0 };

const sumOf = (numbers: number[]) => numbers.reduce((sum, number) => sum + number, 0);
const sizeOf = ({ sizes }: FileList, index: number) => sizes?.[index] ?? 1;
const totalOf = (list: FileList) => sumOf(list.urls.map((_, index) => sizeOf(list, index)));

/** `listFiles` gives null when the list cannot be read now. Two kinds may need the same file. */
export function createOfflineFiles<Kind extends string>(store: string, kinds: readonly Kind[], listFiles: (kind: Kind) => Promise<FileList | null>) {
    let states = Object.fromEntries(kinds.map((kind) => [kind, UNKNOWN])) as Record<Kind, OfflineState>;
    const listeners = new Set<() => void>();
    const downloads = new Map<Kind, AbortController>();

    function change(kind: Kind, state: Partial<OfflineState>): void {
        states = { ...states, [kind]: { ...states[kind], ...state } };
        for (const listener of [...listeners]) listener();
    }

    const addressesIn = async (cache: Cache) => new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));

    /** Looks what is on the device now. */
    async function look(kind: Kind): Promise<void> {
        if (downloads.has(kind)) return;
        const [list, cache] = await Promise.all([listFiles(kind), openStore(store)]);
        if (downloads.has(kind)) return;
        if (!list || !cache) {
            change(kind, { status: 'unavailable' });
            return;
        }
        const onDevice = await addressesIn(cache);
        if (downloads.has(kind)) return;
        const total = totalOf(list);
        const kept = sumOf(list.urls.map((url, index) => (onDevice.has(url) ? sizeOf(list, index) : 0)));
        change(kind, { status: list.urls.every((url) => onDevice.has(url)) ? 'complete' : 'incomplete', kept, total, bytes: list.bytes });
    }

    async function download(kind: Kind): Promise<void> {
        if (downloads.has(kind)) return;
        const stop = new AbortController();
        downloads.set(kind, stop);
        const { signal } = stop;
        const list = await listFiles(kind);
        const files = (list?.urls ?? []).map((url, index) => ({ url, size: sizeOf(list!, index) }));
        let kept = 0;
        let hasFailed = files.length === 0;
        change(kind, { status: 'downloading', kept, ...(list && { total: totalOf(list), bytes: list.bytes }) });

        const fetchNext = async (): Promise<void> => {
            for (let file = files.pop(); file && !signal.aborted && !hasFailed; file = files.pop()) {
                try {
                    // To the end, so that nothing is counted before it is there
                    await (await fetchKept(store, file.url, signal)).blob();
                    change(kind, { kept: kept += file.size });
                } catch (error) {
                    if (signal.aborted) return;
                    console.warn('A download stopped:', error);
                    hasFailed = true;
                }
            }
        };
        await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));

        downloads.delete(kind);
        // A device that is full uses a file but does not keep it, so look at what is really there
        await look(kind);
        if (!signal.aborted && states[kind].status !== 'complete') change(kind, { status: 'failed' });
    }

    async function remove(kind: Kind): Promise<void> {
        const [list, cache] = await Promise.all([listFiles(kind), openStore(store)]);
        if (list && cache) {
            const onDevice = await addressesIn(cache);
            // What another complete download needs stays
            const others = await Promise.all(kinds.filter((other) => other !== kind && states[other].status !== 'unknown').map(listFiles));
            const needed = new Set(others.flatMap((other) => (other?.urls.every((url) => onDevice.has(url)) ? other.urls : [])));
            await Promise.all(list.urls.filter((url) => !needed.has(url)).map((url) => cache.delete(url)));
        }
        await look(kind);
    }

    return {
        look,
        download,
        /** What has been downloaded stays. */
        stop: (kind: Kind) => downloads.get(kind)?.abort(),
        remove,
        stateOf: (kind: Kind) => states[kind],
        useStates: (): Record<Kind, OfflineState> => useSyncExternalStore((listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }, () => states),
    };
}
