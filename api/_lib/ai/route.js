/** What the three routes of the AI share: who may ask, how often, and what a failure looks like. */
import { nodeRoute, corsHeaders, fail, isoDate, ownFile, RequestError, sendJson } from '../http.js';
import { addressOf, allowRequest } from '../rateLimiter.js';
import { helpText } from '../../../src/utils/aiTexts.js';
import { churchDayOf, SEASON_NAMES } from '../../../src/utils/churchYear.js';
import { dangerIn } from '../../../src/utils/inDanger.js';
import { modelsToAsk } from './client.js';

/** A browser always says from where a question comes, and no page can change that. */
function isFromTheApp({ origin, host, 'x-forwarded-host': forwarded } = {}) {
    if (!origin) return false;
    return 'Access-Control-Allow-Origin' in corsHeaders(origin) || [host, forwarded].filter(Boolean).some((name) => origin === `https://${name}`);
}

/** The request of Vercel in the form that `ownFile` reads. */
const requestOf = ({ headers }) => ({
    url: `${headers['x-forwarded-proto']?.split(',')[0] ?? 'https'}://${headers['x-forwarded-host'] ?? headers.host}/`,
    headers: new Headers(headers.cookie ? { cookie: headers.cookie } : {}),
});

/** Models that may be compared, and only on a test address. */
const TO_COMPARE = ['cloudflare:@cf/google/gemma-4-26b-a4b-it', 'cloudflare:@cf/openai/gpt-oss-120b', 'cloudflare:@cf/qwen/qwen3-30b-a3b-fp8', 'groq:openai/gpt-oss-120b', 'groq:qwen/qwen3.8-27b'];

function oneModel(id) {
    if (process.env.VERCEL_ENV !== 'preview' || !TO_COMPARE.includes(id)) throw new RequestError();
    return modelsToAsk([id]);
}

/** In the log stands which service answered, and how long it took. Never a word of a person. */
const log = (name, tried, started) =>
    console.log(`[AI] ${name}: ${tried.map(({ id, outcome, ms }) => `${id} ${outcome} ${ms}ms`).join(', ') || 'nobody to ask'}. ${Date.now() - started}ms in all`);

/**
 * `read` checks the question and throws a RequestError. `run` gets what it gave, and the tools to answer, and gives
 * `{ body, source, tried }`. `atOnce` may have an answer that needs no AI: then no limit counts, and the log is silent.
 */
export const aiRoute = ({ name, kind, failure, fields, atOnce }, read, run) => nodeRoute({ method: 'POST', failure }, async (req) => {
    if (!isFromTheApp(req.headers)) return fail(403, 'forbidden');
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((field) => field !== 'model' && !fields.includes(field))) throw new RequestError();
    const question = read(body);
    const ready = atOnce?.(question);
    if (ready) return sendJson(200, ready);
    const models = body.model === undefined ? modelsToAsk() : oneModel(body.model);
    if (models.length === 0) return fail(503, 'ai_not_configured');

    // To compare models many questions are asked in a row
    const turn = body.model === undefined ? allowRequest(addressOf(req), kind) : { allowed: true };
    if (!turn.allowed) {
        const reply = fail(429, 'rate_limited');
        reply.headers.set('Retry-After', String(turn.retryAfter));
        return reply;
    }

    const started = Date.now();
    try {
        const { body: answer, source, tried } = await run(question, { request: requestOf(req), models });
        log(name, tried, started);
        return sendJson(200, body.model === undefined ? answer : { ...answer, source, ms: Date.now() - started });
    } catch (error) {
        if (!error?.tried) throw error;
        log(name, error.tried, started);
        return fail(502, failure);
    }
});

// ─── Someone in danger ─────────────────────────────────────────────────────

// The app looks for it itself, and sends nothing. This is for versions of it from before January 2027.
export const helpFor = (text, language) => (dangerIn(text) === 'person' ? { response: helpText('person', language) } : null);
export const withHelp = (text, language, answer) => (dangerIn(text) === 'topic' ? `${helpText('topic', language)}\n\n${answer}` : answer);

// ─── Reading a question ────────────────────────────────────────────────────

/** A text of the app, up to its limit. */
export function textOf(value, most, { isNeeded = false } = {}) {
    const text = value ?? '';
    if (typeof text !== 'string' || text.length > most || (isNeeded && !text.trim())) throw new RequestError();
    return text;
}

export function oneOf(value, known, otherwise) {
    const chosen = value ?? otherwise;
    if (!known.includes(chosen)) throw new RequestError();
    return chosen;
}

/** The day of the person, if the app sent it. */
export const dayOf = (value) => (value === undefined ? undefined : isoDate(value));

const FIRST_YEAR = 2026;
const LAST_YEAR = 2028;

/** "Sunday, January 3, 2027. The Epiphany of the Lord, Christmas". Without the calendar it is only the date. */
export async function aboutTheDay(date, language, request) {
    if (!date) return '';
    const day = new Date(date).toLocaleDateString(language === 'es' ? 'es-US' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    const year = Number(date.slice(0, 4));
    let church = { title: '', ...churchDayOf(date) };
    try {
        if (year >= FIRST_YEAR && year <= LAST_YEAR) church = (await ownFile(`/liturgy/v1/${year}.${language}.json`, request))[date.slice(5)] ?? church;
    } catch {
        // The date alone is enough
    }
    return `${day}. ${[church.title, SEASON_NAMES[language][church.season]].filter(Boolean).join('. ')}`;
}
