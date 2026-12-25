/**
 * The recorded prayers: which there are, and where their sound comes from.
 *
 * They are not part of the installation. Each is kept on the device when it is
 * first played, or all at once with "Download prayers for offline"
 * (offlineAudio.ts). How they are made: scripts/audio/README.md
 */
import type { Phrase } from '../engine/prayerSession';
import type { Language } from '../types';

/** With new sound for the same words, use a new number here and in AUDIO_CACHE: the old sound is kept on devices. */
const FOLDER = '/audio/v1';
export const AUDIO_CACHE = 'prayer-audio-v1';

export interface Recording {
    url: string;
    /** Its length at the speed at which it was recorded. */
    seconds: number;
}

interface RecordingList {
    /** Of all the files together. */
    bytes: number;
    clips: ReadonlyMap<string, Recording>;
}

const MANIFEST_PATIENCE = 4_000;
const CLIP_PATIENCE = 4_000;
/** After a file did not come in time, the prayer does not wait that long for each of the next ones. */
const SHORT_PATIENCE = 500;
const TROUBLE_LASTS = 30_000;
const KEPT_IN_MEMORY = 40;

const keyOf = (voice: Phrase['voice'], text: string) => `${voice === 'female' ? 'leader' : 'response'}|${text}`;

// ─── Which recordings there are ────────────────────────────────────────────

const lists = new Map<Language, RecordingList>();
const loading = new Map<Language, Promise<RecordingList | null>>();
const failedAt = new Map<Language, number>();

async function fetchList(language: Language): Promise<RecordingList> {
    const response = await fetch(`${FOLDER}/${language}/manifest.json`, { signal: AbortSignal.timeout(MANIFEST_PATIENCE) });
    if (!response.ok) throw new Error(`The list of recordings answered ${response.status}`);
    const { bytes, clips } = (await response.json()) as { bytes: number; clips: Record<string, [id: string, seconds: number]> };
    return {
        bytes,
        clips: new Map(Object.entries(clips).map(([key, [id, seconds]]) => [key, { url: `${FOLDER}/${language}/${id}.m4a`, seconds }])),
    };
}

/** Resolves to null when the list cannot be read now. Never rejects. */
export function loadRecordings(language: Language): Promise<RecordingList | null> {
    const known = lists.get(language);
    if (known) return Promise.resolve(known);
    let request = loading.get(language);
    if (!request) {
        request = fetchList(language).then((list) => {
            lists.set(language, list);
            return list;
        }).catch((error) => {
            console.warn('No recorded prayers now, the voice of the device is used:', error);
            failedAt.set(language, Date.now());
            return null;
        }).finally(() => loading.delete(language));
        loading.set(language, request);
    }
    return request;
}

/** Whether `recordingOf` can tell now. After a failure the list is not asked for again at once. */
export const isListKnown = (language: Language) => lists.has(language) || Date.now() - (failedAt.get(language) ?? -Infinity) < TROUBLE_LASTS;

export const recordingOf = (language: Language, voice: Phrase['voice'], text: string): Recording | undefined =>
    lists.get(language)?.clips.get(keyOf(voice, text));

// ─── Their sound ───────────────────────────────────────────────────────────

/** Not every browser has it, for example on a page without https. */
export const openAudioCache = async (): Promise<Cache | undefined> => {
    try {
        return await globalThis.caches?.open(AUDIO_CACHE);
    } catch {
        return undefined;
    }
};

/** From the device, or else from the internet; then it is kept on the device. */
export async function fetchSound(url: string, signal?: AbortSignal): Promise<Blob> {
    const cache = await openAudioCache();
    const kept = await cache?.match(url);
    if (kept) return kept.blob();
    const response = await fetch(url, { signal });
    // A server may answer with the start page of the app when there is no such file
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error(`No recording at ${url}`);
    // When the device is full, it is still played
    await cache?.put(url, response.clone()).catch((error) => console.warn('A recording could not be kept:', error));
    return response.blob();
}

/** The latest ones, ready to play. */
const ready = new Map<string, Promise<string>>();

function openSound(url: string): Promise<string> {
    const known = ready.get(url);
    const sound = known ?? fetchSound(url).then((blob) => URL.createObjectURL(blob));
    if (!known) sound.catch(() => { if (ready.get(url) === sound) ready.delete(url); });
    // The one that was used last goes to the end; the first ones are given up
    ready.delete(url);
    ready.set(url, sound);
    if (ready.size > KEPT_IN_MEMORY) {
        const [oldest, unused] = [...ready][0];
        ready.delete(oldest);
        unused.then((address) => URL.revokeObjectURL(address), () => {});
    }
    return sound;
}

let troubleSince = -Infinity;

/** The address with which an audio element can play it. Rejects when that takes too long. */
export function soundOf({ url }: Recording): Promise<string> {
    return new Promise((resolve, reject) => {
        const patience = Date.now() - troubleSince < TROUBLE_LASTS ? SHORT_PATIENCE : CLIP_PATIENCE;
        const timer = setTimeout(() => {
            troubleSince = Date.now();
            reject(new Error(`This recording takes too long: ${url}`));
        }, patience);
        openSound(url).then((address) => {
            troubleSince = -Infinity;
            resolve(address);
        }, reject).finally(() => clearTimeout(timer));
    });
}

/** Its sound could not be played. The next time it is fetched again. */
export async function forgetSound({ url }: Recording): Promise<void> {
    const sound = ready.get(url);
    ready.delete(url);
    sound?.then((address) => URL.revokeObjectURL(address), () => {});
    await (await openAudioCache())?.delete(url);
}

/** Someone who asked their device to save data gets one recording at a time. */
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Gets what is said next, so that nothing has to be waited for. Resolves to the address of the first one, or to null. */
export async function getReady(recordings: Recording[]): Promise<string | null> {
    // A recording that fails here is tried again when it is needed
    const sounds = recordings.slice(0, savesData() ? 1 : undefined).map(({ url }) => openSound(url).catch(() => null));
    return (await sounds[0]) ?? null;
}
