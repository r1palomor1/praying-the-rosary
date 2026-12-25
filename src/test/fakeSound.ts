/** Audio elements, a store for recordings and an internet, all without sound. For the tests of the recorded prayers. */
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import type { Language } from '../types';

export class FakeAudio {
    static all: FakeAudio[] = [];
    static get playing() { return FakeAudio.all.filter((audio) => !audio.paused && !audio.loop && !audio.src.includes('silence')); }
    static get background() { return FakeAudio.all.find((audio) => audio.loop); }
    src: string;
    loop = false;
    paused = true;
    ended = false;
    currentTime = 0;
    playbackRate = 1;
    defaultPlaybackRate = 1;
    preservesPitch = false;
    preload = '';
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onpause: (() => void) | null = null;

    constructor(src = '') {
        this.src = src;
        FakeAudio.all.push(this);
    }
    load() { this.paused = true; }
    play() {
        this.paused = false;
        this.ended = false;
        return Promise.resolve();
    }
    pause() {
        if (this.paused) return;
        this.paused = true;
        this.onpause?.();
    }
    /** It is heard to its end. A browser reports the pause first. */
    end() {
        this.paused = true;
        this.ended = true;
        this.onpause?.();
        this.onended?.();
    }
}

type Answer = 'ok' | 'missing' | 'start page' | 'never' | 'offline';

export function installFakeSound() {
    FakeAudio.all = [];
    const kept = new Map<string, Response>();
    const asked: string[] = [];
    const state: { answer: (url: string) => Answer; takes: number } = { answer: () => 'ok', takes: 0 };
    let made = 0;

    vi.stubGlobal('Audio', FakeAudio);
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
        const { from } = blob as Blob & { from?: string };
        return from ? `blob:${from}#${++made}` : 'blob:silence';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const response = (url: string): Response => ({
        ok: true, headers: new Headers({ 'content-type': 'audio/mp4' }), clone: () => response(url), blob: () => Promise.resolve({ from: url }),
    }) as unknown as Response;
    vi.stubGlobal('caches', {
        open: () => Promise.resolve({
            match: (url: string) => Promise.resolve(kept.get(url)),
            put: (url: string, value: Response) => Promise.resolve(void kept.set(url, value)),
            delete: (url: string) => Promise.resolve(kept.delete(url)),
            keys: () => Promise.resolve([...kept.keys()].map((url) => ({ url: `http://localhost${url}` }))),
        }),
    });
    vi.stubGlobal('fetch', (url: string, { signal }: { signal?: AbortSignal } = {}) => {
        asked.push(url);
        const answer = state.answer(url);
        if (answer === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
        if (answer === 'never') return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))));
        if (answer === 'missing') return Promise.resolve(new Response('', { status: 404 }));
        if (answer === 'start page') return Promise.resolve(new Response('<html>', { headers: { 'content-type': 'text/html' } }));
        if (url.endsWith('manifest.json')) return Promise.resolve(new Response(readFileSync(`public${url}`, 'utf8')));
        return state.takes ? new Promise((resolve) => setTimeout(() => resolve(response(url)), state.takes)) : Promise.resolve(response(url));
    });
    return { kept, asked, state };
}

const words = new Map<string, string>();
/** Which words the recording at this address says. */
export function wordsAt(address: string): string {
    if (words.size === 0) {
        for (const language of ['en', 'es'] as Language[]) {
            const { clips } = JSON.parse(readFileSync(`public/audio/v1/${language}/manifest.json`, 'utf8')) as { clips: Record<string, [string, number]> };
            for (const [key, [id]] of Object.entries(clips)) words.set(id, key.split('|')[1]);
        }
    }
    return words.get(/(\w+)\.m4a/.exec(address)?.[1] ?? '') ?? address;
}
