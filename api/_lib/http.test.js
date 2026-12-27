// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { corsHeaders, edgeRoute, fail, fetchFrom, fetchWithTimeout, isoDate, nodeRoute, reasonOf, RequestError, sendJson } from './http.js';

const answers = (...list) => {
    const fetch = vi.fn(async () => {
        const next = list.length > 1 ? list.shift() : list[0];
        if (next instanceof Error) throw next;
        return new Response('text', { status: next });
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
};
/** Never answers, but listens when it is told to stop. */
const silence = () => {
    const fetch = vi.fn((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
    vi.stubGlobal('fetch', fetch);
    return fetch;
};

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('fetchWithTimeout', () => {
    it('gives its own plain name, and nothing about a person', async () => {
        const fetch = answers(200);
        await fetchWithTimeout('https://source.test');
        expect(fetch.mock.calls[0][1].headers).toEqual({ 'User-Agent': 'PrayingTheRosaryApp/1.0' });
    });

    it.each([['a lost connection', new TypeError('fetch failed')], ['too many requests', 429], ['a server error', 503]])('tries once more after %s', async (_, first) => {
        const fetch = answers(first, 200);
        const started = Date.now();
        expect((await fetchWithTimeout('https://source.test')).status).toBe(200);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(Date.now() - started).toBeGreaterThanOrEqual(290);
    });

    it.each([400, 403, 404])('does not ask again after status %i', async (status) => {
        const fetch = answers(status);
        expect((await fetchWithTimeout('https://source.test')).status).toBe(status);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('gives up after the last try', async () => {
        const fetch = answers(500);
        expect((await fetchWithTimeout('https://source.test')).status).toBe(500);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('stops waiting, and does not wait a second time', async () => {
        const fetch = silence();
        const error = await fetchWithTimeout('https://source.test', { timeoutMs: 40 }).catch((e) => e);
        expect(reasonOf(error)).toBe('timeout');
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('stops when it is no longer needed', async () => {
        silence();
        const stop = new AbortController();
        const asked = fetchWithTimeout('https://source.test', { signal: stop.signal });
        stop.abort();
        await expect(asked).rejects.toThrow();
    });
});

describe('reasons', () => {
    it('are short codes', async () => {
        answers(403);
        expect(reasonOf(await fetchFrom('https://source.test').catch((e) => e))).toBe('http_403');
        answers(new TypeError('fetch failed: secret-host'));
        expect(reasonOf(await fetchFrom('https://source.test', { retries: 0 }).catch((e) => e))).toBe('network');
        expect(reasonOf(new SyntaxError('Unexpected token < in the page of the source'))).toBe('unreadable');
        expect(reasonOf(new Error('something else'))).toBe('error');
    });
});

describe('answers', () => {
    it('keeps a good answer for an hour, and longer when the source is down', () => {
        expect(sendJson(200, { a: 1 }, { cache: true }).headers.get('cache-control')).toBe('public, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800');
    });

    it('never keeps an empty or a failed answer', () => {
        expect(sendJson(200, { readings: [] }).headers.get('cache-control')).toBe('no-store');
        expect(sendJson(502, {}, { cache: true }).headers.get('cache-control')).toBe('no-store');
        expect(fail(502, 'readings_unavailable').headers.get('cache-control')).toBe('no-store');
    });

    it('says only a code when something failed', async () => {
        const reply = fail(502, 'readings_unavailable');
        expect(reply.status).toBe(502);
        expect(await reply.json()).toEqual({ error: 'readings_unavailable' });
    });
});

describe('corsHeaders', () => {
    it.each(['https://praying-the-rosary.vercel.app', 'http://localhost:5173', 'http://127.0.0.1:5199', 'https://localhost'])('lets %s in', (origin) => {
        expect(corsHeaders(origin)['Access-Control-Allow-Origin']).toBe(origin);
    });

    it.each(['https://other.test', 'https://praying-the-rosary.vercel.app.other.test', 'http://localhost.other.test', 'null', '', null, undefined])('does not let %s in', (origin) => {
        expect(corsHeaders(origin)).toEqual({ Vary: 'Origin' });
    });
});

describe('isoDate', () => {
    it('knows real dates in both forms', () => {
        expect(isoDate('2026-12-23')).toBe('2026-12-23');
        expect(isoDate('122326')).toBe('2026-12-23');
        expect(isoDate('2028-02-29')).toBe('2028-02-29');
    });

    it.each(['2026-02-29', '2026-13-01', '2026-00-10', '023026', '133126', '2026-1-1', '12232026', 'today', '', null, '2026-12-23/../x'])('rejects %s', (value) => {
        expect(() => isoDate(value)).toThrow(RequestError);
    });
});

describe('a route', () => {
    const ask = (route, init) => route(new Request('https://praying-the-rosary.vercel.app/api/test?name=a', init));
    /** What Vercel gives to a function of its other kind. */
    const nodeAnswer = async (route, req) => {
        const seen = { headers: {} };
        const res = {
            status(code) { seen.status = code; return res; },
            setHeader(name, value) { seen.headers[name.toLowerCase()] = value; return res; },
            end(text) { seen.text = text; },
        };
        await route({ method: 'GET', headers: {}, query: {}, ...req }, res);
        return seen;
    };

    it('passes the question on', async () => {
        const reply = await ask(edgeRoute({ failure: 'test_unavailable' }, async (query) => sendJson(200, { name: query.get('name') })), { headers: { origin: 'http://localhost:5173' } });
        expect(await reply.json()).toEqual({ name: 'a' });
        expect(reply.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
        expect(reply.headers.get('access-control-allow-credentials')).toBeNull();
    });

    it.each([['a source that failed', () => { throw new Error('secret detail'); }, 502, 'test_unavailable'], ['a wrong question', () => { throw new RequestError(); }, 400, 'bad_request']])('%s: only a code, the rest goes to the log', async (_, run, status, code) => {
        const edge = await ask(edgeRoute({ failure: 'test_unavailable' }, async () => run()));
        expect([edge.status, await edge.text()]).toEqual([status, JSON.stringify({ error: code })]);
        const node = await nodeAnswer(nodeRoute({ failure: 'test_unavailable' }, async () => run()));
        expect([node.status, node.text]).toEqual([status, JSON.stringify({ error: code })]);
        expect(node.headers['cache-control']).toBe('no-store');
    });

    it('answers the question that a browser asks first, and refuses other ways of asking', async () => {
        const run = vi.fn();
        const route = edgeRoute({ method: 'POST', failure: 'test_unavailable' }, run);
        const first = await ask(route, { method: 'OPTIONS', headers: { origin: 'https://localhost' } });
        expect([first.status, first.headers.get('access-control-allow-origin')]).toEqual([204, 'https://localhost']);
        expect((await ask(route)).status).toBe(405);
        const node = nodeRoute({ method: 'POST', failure: 'test_unavailable' }, run);
        expect((await nodeAnswer(node, { method: 'OPTIONS' })).status).toBe(204);
        expect((await nodeAnswer(node, { method: 'GET' })).text).toBe('{"error":"method_not_allowed"}');
        expect(run).not.toHaveBeenCalled();
    });
});
