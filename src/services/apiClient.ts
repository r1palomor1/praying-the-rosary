/** The only place that calls the server of the app. */

export type ApiProblem = 'offline' | 'timeout' | 'unavailable' | 'rate_limited' | 'bad_request';

export class ApiError extends Error {
    readonly kind: ApiProblem;
    /** After too many questions: how long until the next one, in milliseconds. */
    readonly waitMs?: number;

    constructor(kind: ApiProblem, about: string, waitMs?: number) {
        super(`${about}: ${kind}`);
        this.name = 'ApiError';
        this.kind = kind;
        this.waitMs = waitMs;
    }
}

interface ApiOptions {
    /** How long this caller waits, in milliseconds. */
    limitMs?: number;
    /** For a caller that leaves. It then gets an AbortError. */
    signal?: AbortSignal;
}

const LIMIT_MS = 8_000;
/** The AI writes its whole answer before it sends the first word. */
const AI_LIMIT_MS = 45_000;

/** The server is part of the app. While developing there is none, so the live one answers. */
const addressOf = (route: string) =>
    `${import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? 'https://praying-the-rosary.vercel.app' : '')}/api/${route}`;

const problemOfStatus = (status: number): ApiProblem => {
    if (status === 429) return 'rate_limited';
    return [400, 405, 413, 422].includes(status) ? 'bad_request' : 'unavailable';
};

async function send(route: string, url: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    try {
        response = await fetch(url, init);
    } catch {
        throw new ApiError(navigator.onLine ? 'unavailable' : 'offline', route);
    }
    if (!response.ok) throw new ApiError(problemOfStatus(response.status), route, Number(response.headers.get('Retry-After')) * 1000 || undefined);
    return response.json().catch(() => { throw new ApiError('unavailable', route); });
}

interface SharedRequest {
    answer: Promise<unknown>;
    stop: AbortController;
    /** How many wait for it. */
    waiting: number;
}
const onTheirWay = new Map<string, SharedRequest>();

/** Everyone who asks the same thing at the same time shares one request. Each has an own limit. */
function ask<T>(route: string, url: string, init: RequestInit, limitMs: number, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(signal.reason);

    const key = `${url} ${init.body ?? ''}`;
    let request = onTheirWay.get(key);
    if (!request) {
        const stop = new AbortController();
        request = { answer: send(route, url, { ...init, signal: stop.signal }), stop, waiting: 0 };
        onTheirWay.set(key, request);
    }
    const shared = request;
    const isOver = () => { if (onTheirWay.get(key) === shared) onTheirWay.delete(key); };
    shared.waiting++;

    return new Promise<T>((resolve, reject) => {
        const leave = (reason: unknown) => {
            reject(reason);
            done();
            if (shared.waiting === 0) {
                isOver();
                shared.stop.abort();
            }
        };
        const onAbort = () => leave(signal!.reason);
        const timer = setTimeout(() => leave(new ApiError('timeout', route)), limitMs);
        let isDone = false;
        const done = () => {
            if (isDone) return;
            isDone = true;
            shared.waiting--;
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
        };
        signal?.addEventListener('abort', onAbort);
        shared.answer.then((answer) => resolve(answer as T), reject).finally(() => { isOver(); done(); });
    });
}

/** `route` is the name after /api/. Fails with an ApiError. */
export function apiGet<T>(route: string, query: Record<string, string> = {}, { limitMs = LIMIT_MS, signal }: ApiOptions = {}): Promise<T> {
    const search = new URLSearchParams(query).toString();
    return ask<T>(route, addressOf(route) + (search && `?${search}`), {}, limitMs, signal);
}

/** For the AI: it waits longer. Fails with an ApiError. */
export function apiPost<T>(route: string, body: unknown, { limitMs = AI_LIMIT_MS, signal }: ApiOptions = {}): Promise<T> {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return ask<T>(route, addressOf(route), init, limitMs, signal);
}
