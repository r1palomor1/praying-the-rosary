import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, apiPost } from './apiClient';

const LIVE = 'https://praying-the-rosary.vercel.app';
const reply = (body: unknown, status = 200, headers?: HeadersInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });

/** Never answers, but listens when it is told to stop. */
const silence = () => {
    const fetch = vi.fn((_: string, { signal }: RequestInit) => new Promise<Response>((_resolve, reject) => {
        signal!.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')));
    }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
};
const answerWith = (answer: () => Response | Promise<Response>) => {
    const fetch = vi.fn(async (...asked: [string, RequestInit]) => { void asked; return answer(); });
    vi.stubGlobal('fetch', fetch);
    return fetch;
};
const problemOf = (asked: Promise<unknown>) => asked.then(() => 'none', (error: unknown) => (error instanceof ApiError ? error.kind : error));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the address', () => {
    it('is the live app while developing', async () => {
        const fetch = answerWith(() => reply({ text: 'Invented' }));
        expect(await apiGet('bible', { citation: 'John 1', lang: 'es' })).toEqual({ text: 'Invented' });
        expect(fetch.mock.calls[0][0]).toBe(`${LIVE}/api/bible?citation=John+1&lang=es`);
    });

    it('is its own one in the real app, or another one that was chosen', async () => {
        const fetch = answerWith(() => reply({}));
        vi.stubEnv('DEV', false);
        await apiGet('health');
        vi.stubEnv('VITE_API_BASE', 'https://other.test');
        await apiPost('ai-chat', { userPrompt: 'Invented' });
        expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/health', 'https://other.test/api/ai-chat']);
        expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"userPrompt":"Invented"}' });
    });
});

describe('what can go wrong', () => {
    it.each([
        [400, 'bad_request'], [404, 'unavailable'], [405, 'bad_request'], [429, 'rate_limited'], [500, 'unavailable'], [502, 'unavailable'], [503, 'unavailable'],
    ])('status %i is %s', async (status, kind) => {
        answerWith(() => reply({ error: 'code' }, status));
        expect(await problemOf(apiGet('readings'))).toBe(kind);
    });

    it('too many questions: it knows how long to wait', async () => {
        answerWith(() => reply({ error: 'rate_limited' }, 429, { 'Retry-After': '240' }));
        await expect(apiPost('ai-chat', {})).rejects.toMatchObject({ kind: 'rate_limited', waitMs: 240_000 });
        answerWith(() => reply({ error: 'rate_limited' }, 429));
        await expect(apiPost('ai-chat', {})).rejects.toMatchObject({ kind: 'rate_limited', waitMs: undefined });
    });

    it('an answer that is not JSON', async () => {
        answerWith(() => reply('<html>Sign in</html>'));
        expect(await problemOf(apiGet('readings'))).toBe('unavailable');
    });

    it('no connection: the device knows it, or the server cannot be reached', async () => {
        answerWith(() => Promise.reject(new TypeError('Failed to fetch')));
        const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        expect(await problemOf(apiGet('readings'))).toBe('offline');
        online.mockReturnValue(true);
        expect(await problemOf(apiGet('readings'))).toBe('unavailable');
    });

    it.each([['a question', () => apiGet('readings'), 8_000], ['the AI', () => apiPost('sermon', {}), 45_000], ['its own limit', () => apiGet('bible', {}, { limitMs: 20_000 }), 20_000]])('waits no longer than allowed: %s', async (_, ask, limit) => {
        const fetch = silence();
        const problem = vi.fn();
        void problemOf(ask()).then(problem);
        await vi.advanceTimersByTimeAsync(limit - 1);
        expect(problem).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(problem).toHaveBeenCalledWith('timeout');
        expect(fetch.mock.calls[0][1].signal!.aborted).toBe(true);
    });

    it('the limit also holds while the answer is coming in', async () => {
        answerWith(() => new Response(new ReadableStream()));
        const problem = problemOf(apiGet('readings'));
        await vi.advanceTimersByTimeAsync(8_000);
        expect(await problem).toBe('timeout');
    });
});

describe('the same question twice', () => {
    it('is asked once while it is on its way, and again later', async () => {
        const fetch = answerWith(() => reply({ a: 1 }));
        expect(await Promise.all([apiGet('liturgy', { date: '2026-12-23' }), apiGet('liturgy', { date: '2026-12-23' })])).toEqual([{ a: 1 }, { a: 1 }]);
        expect(fetch).toHaveBeenCalledTimes(1);
        await apiGet('liturgy', { date: '2026-12-23' });
        await Promise.all([apiPost('ai-chat', { userPrompt: 'a' }), apiPost('ai-chat', { userPrompt: 'b' })]);
        expect(fetch).toHaveBeenCalledTimes(4);
    });

    it('one of them gives up: the other still gets its answer', async () => {
        let send: (answer: Response) => void = () => {};
        const fetch = answerWith(() => new Promise((resolve) => { send = resolve; }));
        const leave = new AbortController();
        const first = problemOf(apiGet('liturgy', {}, { signal: leave.signal }));
        const second = apiGet('liturgy');
        leave.abort();
        expect(await first).toMatchObject({ name: 'AbortError' });
        expect(fetch.mock.calls[0][1].signal!.aborted).toBe(false);
        send(reply({ a: 1 }));
        expect(await second).toEqual({ a: 1 });
    });

    it('when nobody waits any more the request stops, and the next one starts afresh', async () => {
        const fetch = silence();
        const leave = new AbortController();
        const left = problemOf(apiGet('liturgy', {}, { signal: leave.signal }));
        leave.abort();
        const next = problemOf(apiGet('liturgy'));
        await left;
        expect(fetch.mock.calls.map(([, { signal }]) => signal!.aborted)).toEqual([true, false]);
        await vi.advanceTimersByTimeAsync(8_000);
        expect(await next).toBe('timeout');
    });

    it('someone who left before asking gets nothing', async () => {
        const fetch = silence();
        expect(await problemOf(apiGet('liturgy', {}, { signal: AbortSignal.abort() }))).toMatchObject({ name: 'AbortError' });
        expect(fetch).not.toHaveBeenCalled();
    });
});

it('nothing else in the app calls the server', () => {
    const others = readdirSync('src', { recursive: true, encoding: 'utf8' })
        .map((file) => file.replaceAll('\\', '/'))
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$|^test\/|^legacy\/|^services\/apiClient\.ts$/.test(file))
        .filter((file) => /['"`/]api\/|vercel\.app/.test(readFileSync(`src/${file}`, 'utf8')));
    expect(others).toEqual([]);
});
