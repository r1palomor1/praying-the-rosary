/**
 * What all routes share: asking a source, checking a question, and answering the app.
 * It uses only what both kinds of Vercel functions have.
 */

/** A source that did not help. `reason` is a short code, such as http_403, timeout or empty. */
export class SourceError extends Error {
    constructor(reason) {
        super(reason);
        this.reason = reason;
    }
}

/** A question that cannot be answered, and why. */
export class RequestError extends Error {
    constructor(status = 400, code = 'bad_request') {
        super(code);
        this.status = status;
        this.code = code;
    }
}

/** The short code for anything that can go wrong with a source. */
export function reasonOf(error) {
    if (error instanceof SourceError) return error.reason;
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return 'timeout';
    if (error instanceof TypeError) return 'network';
    if (error instanceof SyntaxError) return 'unreadable';
    return 'error';
}

const RETRY_DELAY_MS = 300;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Asks a source, with a limit that also covers reading the answer. After a lost connection, a 429 or a
 * server error it tries again. After its limit it does not: whoever asked has waited long enough.
 */
export async function fetchWithTimeout(url, { timeoutMs = 5000, retries = 1, signal, headers, redirect, method, body } = {}) {
    for (let left = retries; ; left--) {
        // Made by hand: AbortSignal.any and .timeout are not certain to exist at the edge
        const limit = new AbortController();
        setTimeout(() => limit.abort(new SourceError('timeout')), timeoutMs);
        const stop = () => limit.abort(signal.reason);
        if (signal?.aborted) stop();
        signal?.addEventListener('abort', stop);
        try {
            const response = await fetch(url, { headers: { 'User-Agent': 'PrayingTheRosaryApp/1.0', ...headers }, signal: limit.signal, ...(redirect && { redirect }), ...(method && { method, body }) });
            if (left <= 0 || (response.status !== 429 && response.status < 500)) return response;
        } catch (error) {
            if (left <= 0 || limit.signal.aborted) throw error;
        }
        await wait(RETRY_DELAY_MS);
    }
}

/** The same, and anything but a good answer is a failure. */
export async function fetchFrom(url, options) {
    const response = await fetchWithTimeout(url, options);
    if (!response.ok) throw new SourceError(`http_${response.status}`);
    return response;
}

/** A file of the app, from the same address as the route. A test address asks for a sign-in, so the one of the person goes along. */
export async function ownFile(path, request) {
    const cookie = request.headers.get('cookie');
    const response = await fetchFrom(new URL(path, request.url), { headers: cookie ? { cookie } : {}, redirect: 'manual' });
    return response.json();
}

const GOOD_ANSWER = 'public, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800';

/** `cache` is for good and complete answers only. It may also be a rule of its own. An error is never kept. */
export function sendJson(status, body, { cache = false } = {}) {
    const rule = typeof cache === 'string' ? cache : GOOD_ANSWER;
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': cache && status < 400 ? rule : 'no-store' },
    });
}

/** Only a code, never what a source or a program said: that belongs in the log of the server. */
export const fail = (status, code) => sendJson(status, { error: code });

/** The live address, a computer that builds the app, and the Android app. A preview asks its own address. */
const OWN_ORIGIN = /^(https:\/\/praying-the-rosary\.vercel\.app|https:\/\/localhost|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/;

export const corsHeaders = (origin) => ({
    Vary: 'Origin',
    ...(OWN_ORIGIN.test(origin ?? '') && {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Expose-Headers': 'Retry-After',
    }),
});

/** English when nothing was asked for. */
export function languageOf(value) {
    const language = value ?? 'en';
    if (language !== 'en' && language !== 'es') throw new RequestError();
    return language;
}

/** A real day, as YYYY-MM-DD or, from older versions of the app, MMDDYY. Gives YYYY-MM-DD. */
export function isoDate(value) {
    const text = String(value ?? '').replace(/^(\d\d)(\d\d)(\d\d)$/, '20$3-$1-$2');
    const day = /^\d{4}-\d\d-\d\d$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
    // February 30 would quietly become March 2
    if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== text) throw new RequestError();
    return text;
}

async function answer({ method = 'GET', failure }, asked, origin, run) {
    let response;
    if (asked === 'OPTIONS') response = new Response(null, { status: 204 });
    else if (asked !== method && !(asked === 'HEAD' && method === 'GET')) response = fail(405, 'method_not_allowed');
    else {
        try {
            response = await run();
        } catch (error) {
            if (error instanceof RequestError) response = fail(error.status, error.code);
            else {
                console.error(`[${failure}]`, reasonOf(error), error);
                response = fail(502, failure);
            }
        }
    }
    for (const [name, value] of Object.entries(corsHeaders(origin))) response.headers.set(name, value);
    return response;
}

/** A route that runs at the edge. `run` gets the search parameters and the request, and gives a Response. */
export const edgeRoute = (rules, run) => (request) =>
    answer(rules, request.method, request.headers.get('origin'), () => run(new URL(request.url).searchParams, request));

/** A route that runs in Node.js. `run` gets the request of Vercel, with `query` and `body`, and gives a Response. */
export const nodeRoute = (rules, run) => async (req, res) => {
    const response = await answer(rules, req.method, req.headers?.origin, () => run(req));
    res.status(response.status);
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(await response.text());
};
