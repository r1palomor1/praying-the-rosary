/** A store for books and an internet that has the books of the app. For the tests of the Bible. */
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';

type Answer = 'ok' | 'missing' | 'start page' | 'damaged' | 'offline';

export function installFakeBible() {
    const kept = new Map<string, string>();
    const asked: string[] = [];
    const state: { answer: (url: string) => Answer } = { answer: () => 'ok' };
    vi.stubGlobal('caches', {
        open: () => Promise.resolve({
            match: (url: string) => Promise.resolve(kept.has(url) ? new Response(kept.get(url)) : undefined),
            put: async (url: string, response: Response) => void kept.set(url, await response.text()),
            delete: (url: string) => Promise.resolve(kept.delete(url)),
            keys: () => Promise.resolve([...kept.keys()].map((url) => ({ url: `http://localhost${url}` }))),
        }),
    });
    vi.stubGlobal('fetch', async (url: string) => {
        asked.push(url);
        const answer = state.answer(url);
        if (answer === 'offline') throw new TypeError('Failed to fetch');
        if (answer === 'missing') return new Response('', { status: 404 });
        if (answer === 'start page') return new Response('<html>', { headers: { 'content-type': 'text/html' } });
        const text = readFileSync(`public${url}`, 'utf8');
        return new Response(answer === 'damaged' ? text.slice(0, 500) : text, { headers: { 'content-type': 'application/json' } });
    });
    return { kept, asked, state };
}
