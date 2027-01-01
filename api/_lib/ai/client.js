/**
 * Asks the free AI services, one after the other, until one of them gives a good answer.
 *
 * Both speak the same language, so one small client is enough. Keys come only from the environment of the server. Neither
 * a key nor a word of a person is ever written to the log.
 */
import { runChain } from '../chain.js';
import { fetchWithTimeout, SourceError } from '../http.js';
import { cleanAnswer, isInLanguage, upToLastSentence } from './answer.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const KEY_REST_MS = 10 * MINUTE_MS;
const ANOTHER_MODEL_MS = 6 * 60 * MINUTE_MS;

const env = (name) => process.env[name]?.trim() ?? '';
const bearer = (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });

/** Groq and the models of OpenAI think before they answer. So much room is for that, in tokens. */
const ROOM_TO_THINK = 900;

const SERVICES = {
    cloudflare: {
        id: 'cloudflare',
        isReady: () => Boolean(env('CLOUDFLARE_ACCOUNT_ID') && env('CLOUDFLARE_API_TOKEN')),
        base: () => `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env('CLOUDFLARE_ACCOUNT_ID'))}/ai`,
        chat: '/v1/chat/completions',
        headers: () => bearer(env('CLOUDFLARE_API_TOKEN')),
        models: '/models/search?per_page=100&task=Text%20Generation',
        namesOf: ({ result }) => result.map(({ name, created_at }) => ({ name, made: Date.parse(created_at) || 0 })),
        styleOf: (model) => (/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : /gemma|qwen/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
    },
    groq: {
        id: 'groq',
        isReady: () => Boolean(env('GROQ_API_KEY')),
        base: () => 'https://api.groq.com/openai/v1',
        chat: '/chat/completions',
        headers: () => bearer(env('GROQ_API_KEY')),
        models: '/models',
        namesOf: ({ data }) => data.map(({ id, created }) => ({ name: id, made: created ?? 0 })),
        styleOf: (model) => (/gpt-oss/.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : /qwen/.test(model) ? { reasoning_effort: 'none' } : {}),
    },
};

/** They take turns: when one service fails, the next question goes to the other one. */
const DEFAULT_MODELS = ['cloudflare:@cf/google/gemma-4-26b-a4b-it', 'groq:openai/gpt-oss-120b', 'cloudflare:@cf/qwen/qwen3-30b-a3b-fp8', 'groq:qwen/qwen3.8-27b'];

const readModels = (names) => names.map((name) => name.trim()).flatMap((id) => {
    const [, service, model] = /^(cloudflare|groq):(\S+)$/.exec(id) ?? [];
    return service ? [{ id, service: SERVICES[service], model }] : [];
});

/** The models in their order, of every service that has a key. `AI_MODELS` changes them without touching the code. */
export function modelsToAsk(names = env('AI_MODELS').split(',')) {
    const chosen = readModels(names);
    return (chosen.length > 0 ? chosen : readModels(DEFAULT_MODELS)).filter(({ service }) => service.isReady());
}

// ─── What is known about the services, in memory only ──────────────────────

/** Until when a service or a model is left alone. */
const resting = new Map();
/** What stands in for a model that is gone. */
const standIns = new Map();
export const forgetServices = () => { resting.clear(); standIns.clear(); };

const isResting = (name) => (resting.get(name) ?? 0) > Date.now();
const rest = (name, ms) => resting.set(name, Date.now() + ms);
/** The free answers of Cloudflare come back at midnight UTC. */
const untilMidnight = () => DAY_MS - (Date.now() % DAY_MS);

// ─── A model that is gone ──────────────────────────────────────────────────

const FAMILIES = ['gemma', 'gpt-oss', 'qwen', 'llama', 'mistral'];
/** They are of these families too, but made for something else. */
const OTHER_USE = /guard|coder|vision|embed|whisper|lora|sea-lion|math|distill/i;

/** One of the families we accept, and first of the same family. The newest of them. Never any other. */
async function findAnother({ id, service, model }, options) {
    const response = await fetchWithTimeout(service.base() + service.models, { ...options, headers: service.headers(), retries: 0, timeoutMs: 5_000 });
    if (!response.ok) return undefined;
    const names = service.namesOf(await response.json()).filter(({ name }) => name !== model && !OTHER_USE.test(name)).sort((a, b) => b.made - a.made);
    const own = FAMILIES.find((family) => model.includes(family));
    for (const family of [own, ...FAMILIES]) {
        // "gemma-sea-9" is made by others from a gemma. The family has its number right after the name.
        const found = family && names.find(({ name }) => new RegExp(`/${family}-?\\d`).test(name) || (family === 'gpt-oss' && name.includes(family)) || (family === 'mistral' && /\/mistral-(small|medium|large)/.test(name)));
        if (!found) continue;
        console.warn(`[AI] ${id} is gone. ${found.name} stands in for it. Look at AI_MODELS.`);
        standIns.set(id, { model: found.name, until: Date.now() + ANOTHER_MODEL_MS });
        return found.name;
    }
    return undefined;
}

/** What an error of a service means. Only codes are read, and never its words. */
async function understand(response, { id, service }) {
    const body = await response.json().catch(() => ({}));
    const codes = [body?.error?.code, body?.error?.type, ...(Array.isArray(body?.errors) ? body.errors : [body?.errors]).map((error) => error?.code)].filter(Boolean).map(String);
    const has = (...known) => known.some((code) => codes.includes(code));
    const { status } = response;

    const isGone = status === 404 || status === 410 || has('5007', '5028', '3042', '5035', '5016', '5018', '3041', 'model_not_found', 'model_decommissioned');
    if (isGone) return 'model_gone';
    if (status === 401 || status === 403) {
        console.error(`[AI] ${service.id} refuses the key (http_${status}).`);
        rest(service.id, KEY_REST_MS);
    } else if (status === 429) {
        if (has('3036')) rest(service.id, untilMidnight());
        else rest(id, Math.min(Number(response.headers.get('retry-after')) * 1000 || MINUTE_MS, DAY_MS));
    }
    return `http_${status}`;
}

async function askModel(entry, model, { messages, maxTokens, temperature }, options) {
    const { service } = entry;
    const style = service.styleOf(model);
    const response = await fetchWithTimeout(service.base() + service.chat, {
        ...options, method: 'POST', headers: service.headers(), retries: 0,
        body: JSON.stringify({ model, messages, temperature, max_completion_tokens: maxTokens + (/gpt-oss/.test(model) ? ROOM_TO_THINK : 0), ...style }),
    });
    if (!response.ok) throw new SourceError(await understand(response, entry));
    const choice = (await response.json())?.choices?.[0];
    const text = cleanAnswer(String(choice?.message?.content ?? ''));
    return choice?.finish_reason === 'length' ? upToLastSentence(text) : text;
}

const providerOf = (entry, timeoutMs) => ({
    id: entry.id,
    timeoutMs,
    supports: () => !isResting(entry.service.id) && !isResting(entry.id),
    async load(question, { signal }) {
        const options = { signal, timeoutMs };
        const standIn = standIns.get(entry.id);
        const model = standIn && standIn.until > Date.now() ? standIn.model : entry.model;
        try {
            return await askModel(entry, model, question, options);
        } catch (error) {
            if (error?.reason !== 'model_gone') throw error;
            const another = await findAnother({ ...entry, model }, { signal });
            if (!another) throw error;
            return askModel(entry, another, question, options);
        }
    },
    validate: (text, { language, isGood }) => (!text ? 'empty' : !isInLanguage(text, language) ? 'wrong_language' : isGood?.(text) === false ? 'unusable' : undefined),
});

/** The app waits 45 seconds. */
const BUDGET_MS = 42_000;

/**
 * Gives `{ text, source, tried }`. Fails when nobody has a good answer; the error has `tried`.
 * @param {{ role: string, content: string }[]} messages
 * @param {{ language: 'en' | 'es', maxTokens: number, temperature?: number, headStartMs?: number, isGood?: (text: string) => boolean, models?: ReturnType<typeof modelsToAsk> }} rules
 * `headStartMs`: after that long the next one is asked too. `isGood`: a last check by whoever asks.
 */
export async function askAI(messages, { language, maxTokens, temperature = 0.6, headStartMs = 15_000, isGood, models = modelsToAsk() }) {
    const { data: text, source, tried } = await runChain(
        models.map((entry) => providerOf(entry, BUDGET_MS)),
        { messages, maxTokens, temperature, language, isGood },
        { budgetMs: BUDGET_MS, headStartMs },
    );
    return { text, source, tried };
}

// ─── For the health route ──────────────────────────────────────────────────

/** The list of models costs nothing. It tells whether the key is good and the model is still there. */
export const aiSources = () => Object.values(SERVICES).map((service) => ({
    id: `ai-${service.id}`,
    timeoutMs: 5_000,
    supports: () => true,
    async load(_, { signal }) {
        if (!service.isReady()) throw new SourceError('not_configured');
        const response = await fetchWithTimeout(service.base() + service.models, { signal, headers: service.headers(), retries: 0 });
        if (!response.ok) throw new SourceError(`http_${response.status}`);
        return service.namesOf(await response.json()).map(({ name }) => name);
    },
    validate: (names) => (modelsToAsk().filter((entry) => entry.service === service).every(({ model }) => names.includes(model)) ? undefined : 'model_gone'),
}));
