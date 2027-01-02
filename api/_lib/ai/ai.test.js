// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailures } from '../chain.js';
import { allowRequest, forgetRequests } from '../rateLimiter.js';
import { cleanAnswer, isInLanguage, upToLastSentence, withTrueQuotes } from './answer.js';
import { askAI, forgetServices, modelsToAsk } from './client.js';
import { mentionsIn, openPassages, passagesFor } from './scripture.js';

const CLOUDFLARE = 'https://api.cloudflare.com/client/v4/accounts/acc-1/ai/v1/chat/completions';
const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const ENGLISH = 'The angel greets Mary, and she listens to the word of God with trust.';
const SPANISH = 'El ángel saluda a María, y ella escucha la palabra de Dios con confianza.';

const says = (content, finish_reason = 'stop') => Response.json({ choices: [{ message: { content }, finish_reason }] });
const no = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
/** `replies` is by service, or by model. What is asked is kept. */
let asked;
const services = (replies) => vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const service = String(url).includes('cloudflare') ? 'cloudflare' : 'groq';
    const body = init.body && JSON.parse(init.body);
    asked.push({ url: String(url), service, model: body?.model, body, headers: init.headers });
    const reply = replies[body?.model] ?? replies[init.method === 'POST' ? service : `${service}-models`];
    if (!reply) throw new TypeError('no connection');
    return reply(body);
}));
const ask = (more) => askAI([{ role: 'user', content: 'An invented question' }], { language: 'en', maxTokens: 700, ...more });
const outcomes = async (promise) => (await promise.catch((error) => error)).tried.map(({ id, outcome }) => `${id.split(':')[0]} ${outcome}`);

beforeEach(() => {
    asked = [];
    forgetFailures();
    forgetServices();
    forgetRequests();
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'acc-1');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', 'secret-cf');
    vi.stubEnv('GROQ_API_KEY', 'secret-groq');
    vi.stubEnv('AI_MODELS', '');
    for (const level of ['log', 'warn', 'error']) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('two services, one after the other', () => {
    it('the first one answers, and the second is not asked', async () => {
        services({ cloudflare: () => says(ENGLISH), groq: () => says(ENGLISH) });
        expect(await ask()).toMatchObject({ text: ENGLISH, source: expect.stringMatching(/^cloudflare:@cf\//) });
        expect(asked).toHaveLength(1);
        expect(asked[0]).toMatchObject({ url: CLOUDFLARE, headers: { Authorization: 'Bearer secret-cf' } });
    });

    it.each([
        ['a lost connection', undefined, 'network'],
        ['an error of the server', () => no(500), 'http_500'],
        ['an empty answer', () => says(''), 'empty'],
        ['only thinking, and no answer', () => says('<think>What could I say', 'length'), 'empty'],
        ['the wrong language', () => says(SPANISH), 'wrong_language'],
        ['a page that is not an answer', () => new Response('<html>'), 'unreadable'],
    ])('%s: the second one answers', async (_, cloudflare, outcome) => {
        services({ cloudflare, groq: () => says(ENGLISH) });
        const answer = await ask();
        expect(answer).toMatchObject({ text: ENGLISH, source: expect.stringMatching(/^groq:/) });
        expect(answer.tried[0].outcome).toBe(outcome);
        expect(asked.at(-1)).toMatchObject({ url: GROQ, headers: { Authorization: 'Bearer secret-groq' } });
    });

    it('without one key, the other service is enough. Without any, it says so', async () => {
        vi.stubEnv('CLOUDFLARE_API_TOKEN', '');
        services({ groq: () => says(ENGLISH) });
        expect((await ask()).source).toMatch(/^groq:/);
        vi.stubEnv('GROQ_API_KEY', ' ');
        expect(modelsToAsk()).toEqual([]);
    });

    it('a refused key: the service is left alone for ten minutes, and no key gets into the log', async () => {
        vi.useFakeTimers();
        services({ cloudflare: () => no(401, { error: 'secret-cf is wrong' }), groq: () => says(ENGLISH) });
        await ask();
        await ask();
        expect(asked.map(({ service }) => service)).toEqual(['cloudflare', 'groq', 'groq']);
        vi.advanceTimersByTime(10 * 60_000 + 1);
        await ask();
        expect(asked.at(-2).service).toBe('cloudflare');
        expect(JSON.stringify([console.log, console.warn, console.error].flatMap((log) => log.mock.calls))).not.toMatch(/secret/);
    });

    it('too many questions: the model rests as long as the reply says, and the others go on', async () => {
        vi.useFakeTimers();
        vi.stubEnv('AI_MODELS', 'groq:openai/gpt-oss-120b, cloudflare:@cf/google/gemma-4-26b-a4b-it');
        services({ groq: () => no(429, {}, { 'retry-after': '90' }), cloudflare: () => says(ENGLISH) });
        await ask();
        await ask();
        expect(asked.map(({ service }) => service)).toEqual(['groq', 'cloudflare', 'cloudflare']);
        vi.advanceTimersByTime(91_000);
        await ask();
        expect(asked.at(-2).service).toBe('groq');
    });

    it('when the free answers of Cloudflare are used up, it rests until midnight UTC, with all its models', async () => {
        vi.useFakeTimers({ now: new Date('2027-01-05T21:00:00Z') });
        services({ cloudflare: () => no(429, { errors: [{ code: 3036 }] }), groq: () => says(ENGLISH) });
        await ask();
        vi.setSystemTime(new Date('2027-01-05T23:59:00Z'));
        await ask();
        expect(asked.filter(({ service }) => service === 'cloudflare')).toHaveLength(1);
        vi.setSystemTime(new Date('2027-01-06T00:01:00Z'));
        await ask();
        expect(asked.filter(({ service }) => service === 'cloudflare')).toHaveLength(2);
    });

    it('when nobody can answer, it fails at once and says who was asked', async () => {
        services({ cloudflare: () => no(503), groq: () => no(503) });
        expect(new Set(await outcomes(ask()))).toEqual(new Set(['cloudflare http_503', 'groq http_503']));
    });

    it('a slow one gets help from the second, and nobody waits longer than the limit', async () => {
        vi.useFakeTimers();
        services({ cloudflare: () => new Promise(() => {}), groq: () => says(ENGLISH) });
        const answer = ask({ headStartMs: 12_000 });
        await vi.advanceTimersByTimeAsync(11_900);
        expect(asked).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(200);
        expect((await answer).source).toMatch(/^groq:/);
    });
});

describe('a model that is gone', () => {
    const cloudflareModels = () => Response.json({ result: ['@cf/zai-org/glm-9', '@cf/meta/llama-9-scout', '@cf/google/gemma-sea-9', '@cf/google/gemma-5-30b-it', '@cf/meta/llama-guard-9'].map((name, n) => ({ name, created_at: `2027-01-0${n + 1}` })) });

    it.each([
        ['cloudflare', () => no(400, { errors: [{ code: 5007, message: 'No such model' }] })],
        ['cloudflare', () => no(410, { errors: [{ code: 5028 }] })],
        ['cloudflare', () => no(403, { errors: [{ code: 5035, message: 'This model requires a Workers Paid plan' }] })],
    ])('%s %#: it takes one of the same family, and remembers it for six hours', async (_, gone) => {
        vi.useFakeTimers();
        vi.stubEnv('AI_MODELS', 'cloudflare:@cf/google/gemma-4-26b-a4b-it');
        services({ '@cf/google/gemma-4-26b-a4b-it': gone, '@cf/google/gemma-5-30b-it': () => says(ENGLISH), 'cloudflare-models': cloudflareModels });
        expect(await ask()).toMatchObject({ text: ENGLISH });
        await ask();
        expect(asked.map(({ model }) => model ?? 'list')).toEqual(['@cf/google/gemma-4-26b-a4b-it', 'list', '@cf/google/gemma-5-30b-it', '@cf/google/gemma-5-30b-it']);
        expect(console.warn).toHaveBeenCalled();
        vi.advanceTimersByTime(6 * 3_600_000 + 1);
        await ask();
        expect(asked.at(4).model).toBe('@cf/google/gemma-4-26b-a4b-it');
    });

    it('Groq: another family that we accept, and never one that we do not', async () => {
        vi.stubEnv('AI_MODELS', 'groq:qwen/qwen3.8-27b');
        const gone = () => no(404, { error: { code: 'model_not_found' } });
        const list = (...ids) => () => Response.json({ data: ids.map((id, created) => ({ id, created })) });
        services({ 'qwen/qwen3.8-27b': gone, 'groq-models': list('openai/gpt-oss-safeguard-20b', 'openai/gpt-oss-120b', 'whisper-large-v3', 'acme/unknown-1'), 'openai/gpt-oss-120b': () => says(ENGLISH) });
        expect(await ask()).toMatchObject({ text: ENGLISH });
        forgetServices();
        forgetFailures();
        services({ 'qwen/qwen3.8-27b': gone, 'groq-models': list('acme/unknown-1', 'meta-llama/llama-prompt-guard-2-22m') });
        expect(await outcomes(ask())).toEqual(['groq model_gone']);
    });
});

describe('which models', () => {
    it('by default both services take turns, so that the second one asked is another service', () => {
        expect(modelsToAsk().map(({ service }) => service.id)).toEqual(['cloudflare', 'groq', 'cloudflare', 'groq']);
    });

    it('they can be changed without touching the code, and what is not understood is left out', () => {
        vi.stubEnv('AI_MODELS', 'groq:openai/gpt-oss-120b, nonsense, other:model, cloudflare:@cf/openai/gpt-oss-120b');
        expect(modelsToAsk().map(({ id }) => id)).toEqual(['groq:openai/gpt-oss-120b', 'cloudflare:@cf/openai/gpt-oss-120b']);
        vi.stubEnv('AI_MODELS', 'nonsense');
        expect(modelsToAsk()).toHaveLength(4);
    });

    it('a model that thinks first gets room for it, and the thinking is never sent along', async () => {
        vi.stubEnv('AI_MODELS', 'groq:openai/gpt-oss-120b');
        services({ groq: () => says(ENGLISH) });
        await ask();
        expect(asked[0].body).toMatchObject({ reasoning_effort: 'low', include_reasoning: false });
        expect(asked[0].body.max_completion_tokens).toBeGreaterThan(1000);
        vi.stubEnv('AI_MODELS', 'cloudflare:@cf/google/gemma-4-26b-a4b-it');
        services({ cloudflare: () => says(ENGLISH) });
        await ask();
        expect(asked[1].body).toMatchObject({ chat_template_kwargs: { enable_thinking: false }, max_completion_tokens: 700 });
    });
});

describe('a clean answer', () => {
    it.each([
        ['<think>Let me see.\n\nYes.</think>\n\nMary said yes.', 'Mary said yes.'],
        ['Let me see.</think>Mary said yes.', 'Mary said yes.'],
        ['## Mary\n\n**Mary** said *yes* to `God`.\n\n* One\n* Two\n\n---\n\nShe __trusted__.', 'Mary\n\nMary said yes to God.\n\n- One\n- Two\n\nShe trusted.'],
        ['One.\r\n\r\n\r\n\r\nTwo.', 'One.\n\nTwo.'],
        ['<<<BIBLE\n"[1] Now faith is assurance." (Hebrews 11:1)\nBIBLE>>> We listen.', '"Now faith is assurance." (Hebrews 11:1)\n\nWe listen.'],
        ['[[1]]\nThe numbers of a translation stay', '[[1]]\nThe numbers of a translation stay'],
        ['2 * 3 * 4 is a sum, and _one_ word', '2 * 3 * 4 is a sum, and one word'],
    ])('%#', (text, clean) => expect(cleanAnswer(text)).toBe(clean));

    it('what was cut off ends with its last full sentence', () => {
        expect(upToLastSentence('Mary said yes. “She trusted God.” And then she went to')).toBe('Mary said yes. “She trusted God.”');
        expect(upToLastSentence('Mary said yes.')).toBe('Mary said yes.');
        expect(upToLastSentence('Read Luke 1.38 and')).toBe('');
        expect(upToLastSentence('She said:\n- Yes.\n- I tru')).toBe('She said:\n- Yes.');
    });

    it('an answer that was cut off is used up to there', async () => {
        services({ cloudflare: () => says(`${ENGLISH} And then`, 'length') });
        expect(await ask()).toMatchObject({ text: ENGLISH });
    });

    it('the language', () => {
        expect([isInLanguage(ENGLISH, 'en'), isInLanguage(SPANISH, 'en'), isInLanguage(SPANISH, 'es'), isInLanguage(ENGLISH, 'es')]).toEqual([true, false, true, false]);
        // Too short to tell
        expect(isInLanguage('Amen.', 'es')).toBe(true);
    });
});

/** The files of the app itself. */
const ownFiles = () => vi.stubGlobal('fetch', vi.fn(async (url) => new Response(readFileSync(`public${new URL(url).pathname}`, 'utf8'))));
const REQUEST = { url: 'https://praying-the-rosary.vercel.app/api/ai-chat', headers: new Headers() };

describe('Scripture comes out of the Bible of the app', () => {
    it.each([
        ['What does John 3:16 mean?', ['JHN 3:16-16']],
        ['¿Qué significa Juan 3, 16-17 y el Salmo 23?', ['JHN 3:16-17', 'PSA 23']],
        ['Compare 1 Corinthians 13:4-7, 13 with 1 Jn 4:8.', ['1CO 13:4-7', '1CO 13:13-13', '1JN 4:8-8']],
        ['En el capítulo 5 de Mateo, y en Mt 5:3', ['MAT 5:3-3']],
        ['Is 3 o\'clock a good hour? I am 40. Job 7 hours a day.', []],
        ['Mark 99 and John 3:16', ['JHN 3:16-16']],
        ['Isaiah 7:14 and Génesis 1', ['ISA 7:14-14', 'GEN 1']],
    ])('finds the places in "%s"', (text, places) => {
        expect(mentionsIn(text).map(({ book, chapter, fromVerse, toVerse }) => `${book} ${chapter}${toVerse ? `:${fromVerse}-${toVerse}` : ''}`)).toEqual(places);
    });

    it('the topic and the question: each passage once, with the numbers of our Bible', async () => {
        ownFiles();
        const passages = await openPassages(passagesFor({ topic: 'Responsorial Psalm (Psalm 51:3-4)', question: 'And Luke 1:38?', isOfMass: true }), 'en', REQUEST);
        expect(passages.map(({ title }) => title)).toEqual(['Luke 1:38', 'Psalms 51:1-2']);
        expect(passages[1].text).toMatch(/^\[1\] Have mercy on me, God/);
    });

    it('a long reading is cut at a verse, and every chapter has its share', async () => {
        ownFiles();
        const passages = await openPassages(passagesFor({ topic: 'First Reading (Genesis 1-3)', question: '' }), 'es', REQUEST);
        expect(passages).toHaveLength(3);
        expect(passages.reduce((sum, { text }) => sum + text.length, 0)).toBeLessThanOrEqual(8_000);
        for (const { text } of passages) expect(text).toMatch(/^\[1\] .*[.,;:!?”»"'’)] …$/s);
    });

    it('without the files there are no passages, and the question still goes on', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
        expect(await openPassages(mentionsIn('John 3:16'), 'en', REQUEST)).toEqual([]);
    });
});

describe('quotation marks stand only around words that are really there', () => {
    const LUKE = { title: 'Luke 1:38', text: '[38] Mary said, “Behold, the servant of the Lord; let it be done to me according to your word.” Then the angel departed from her.' };
    const JOHN = { title: 'John 14:6', text: '[6] Jesus said to him, “I am the way, the truth, and the life. No one comes to the Father, except through me.”' };

    it.each([
        ['true words stay as they are', 'She says, "let it be done to me according to your word" (Luke 1:38).', 'She says, "let it be done to me according to your word" (Luke 1:38).'],
        ['with other signs and capitals too', '“Behold the servant of the LORD … according to your word.”', '“Behold the servant of the LORD … according to your word.”'],
        ['another translation becomes ours', 'Jesus says, "I am the way and the truth and the life" (John 14:6).', 'Jesus says, "I am the way, the truth, and the life" (John 14:6).'],
        ['what is nowhere loses the marks', 'The Lord says, "My child, everything will be easy for you" in the Bible.', 'The Lord says, My child, everything will be easy for you in the Bible.'],
        ['a word or two may be marked', 'The "servant" and «la sierva del»', 'The "servant" and «la sierva del»'],
    ])('%s', (_, text, expected) => expect(withTrueQuotes(text, [LUKE, JOHN])).toBe(expected));

    it('the words of the person may be quoted too', () => {
        expect(withTrueQuotes('You ask "why did my friend leave me".', [], ['Why did my friend leave me?'])).toBe('You ask "why did my friend leave me".');
    });
});

describe('fair use', () => {
    it('the 11th question in five minutes has to wait, and is told how long', () => {
        vi.useFakeTimers({ now: new Date('2027-01-05T12:00:00Z') });
        for (let n = 0; n < 10; n++) {
            expect(allowRequest('203.0.113.7')).toEqual({ allowed: true });
            vi.advanceTimersByTime(6_000);
        }
        expect(allowRequest('203.0.113.7')).toEqual({ allowed: false, retryAfter: 240 });
        expect(allowRequest('203.0.113.8')).toEqual({ allowed: true });
        vi.advanceTimersByTime(240_000);
        expect(allowRequest('203.0.113.7')).toEqual({ allowed: true });
    });

    it('sixty a day, and a question that was refused does not count', () => {
        vi.useFakeTimers({ now: new Date('2027-01-05T00:00:00Z') });
        let allowed = 0;
        for (let n = 0; n < 200; n++) {
            if (allowRequest('203.0.113.7').allowed) allowed++;
            vi.advanceTimersByTime(60_000);
        }
        expect(allowed).toBe(60);
        expect(allowRequest('203.0.113.7').retryAfter).toBeGreaterThan(20 * 3_600);
        vi.advanceTimersByTime(21 * 3_600_000);
        expect(allowRequest('203.0.113.7')).toEqual({ allowed: true });
    });

    it('translations are counted on their own', () => {
        for (let n = 0; n < 10; n++) allowRequest('203.0.113.7');
        expect(allowRequest('203.0.113.7').allowed).toBe(false);
        expect(allowRequest('203.0.113.7', 'translate').allowed).toBe(true);
    });
});
