/** Files that stay on the device once they were loaded: the recorded prayers and the Bible. Each kind has a store of its own. */

/** Not every browser has it, for example on a page without https. */
export const openStore = async (store: string): Promise<Cache | undefined> => {
    try {
        return await globalThis.caches?.open(store);
    } catch {
        return undefined;
    }
};

/** From the device, or else from the internet; then it is kept on the device. */
export async function fetchKept(store: string, url: string, signal?: AbortSignal): Promise<Response> {
    const cache = await openStore(store);
    const kept = await cache?.match(url);
    if (kept) return kept;
    const response = await fetch(url, { signal });
    // A server may answer with the start page of the app when there is no such file
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error(`No file at ${url}`);
    // When the device is full, it is still used
    await cache?.put(url, response.clone()).catch((error) => console.warn('A file could not be kept:', error));
    return response;
}

/** Gives up after this time, also when only a part has arrived. */
export async function withLimit<T>(limitMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(new DOMException('It took too long', 'TimeoutError')), limitMs);
    try {
        return await run(stop.signal);
    } finally {
        clearTimeout(timer);
    }
}

const connection = () => (navigator as { connection?: { saveData?: boolean; type?: string } }).connection;

/** Someone asked their device to save data. */
export const savesData = () => connection()?.saveData === true;
/** The device says that it uses mobile data. Not every device says it. */
export const usesMobileData = () => connection()?.type === 'cellular';
