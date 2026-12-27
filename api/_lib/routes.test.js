// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import biblePlan from '../../src/data/bibleInYearPlan.json';
import chat from '../ai-chat.js';
import bible from '../bible.js';
import health, { forgetHealth } from '../health.js';
import liturgy from '../liturgy.js';
import readings from '../readings.js';
import sermon from '../sermon.js';
import translate from '../translate.js';
import vatican from '../vatican-reflection.js';

const calendar = vi.hoisted(() => ({ generateCalendar: vi.fn() }));
vi.mock('romcal', () => ({ Romcal: class { generateCalendar = calendar.generateCalendar; } }));
vi.mock('@romcal/calendar.general-roman/esm/en.js', () => ({ GeneralRoman_En: {} }));
vi.mock('@romcal/calendar.general-roman/esm/es.js', () => ({ GeneralRoman_Es: {} }));
const ai = vi.hoisted(() => ({ chatCompletion: vi.fn(), translation: vi.fn() }));
vi.mock('@huggingface/inference', () => ({ HfInference: class { chatCompletion = ai.chatCompletion; translation = ai.translation; } }));

const GOOD = 'public, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800';
const SECRET = 'connect ECONNREFUSED 10.0.0.7 at /var/task/api/file.js:12';

/** Every source answers with this. */
const source = (reply) => vi.stubGlobal('fetch', vi.fn(async (url) => reply(String(url))));
const get = async (route, query) => {
    const reply = await route(new Request(`https://praying-the-rosary.vercel.app/api/x?${new URLSearchParams(query)}`));
    return { status: reply.status, body: await reply.json(), cache: reply.headers.get('cache-control') };
};
const node = (route, req) => new Promise((resolve) => {
    const seen = { headers: {} };
    const res = {
        status(code) { seen.status = code; return res; },
        setHeader(name, value) { seen.headers[name.toLowerCase()] = value; return res; },
        end(text) { resolve({ status: seen.status, body: JSON.parse(text), cache: seen.headers['cache-control'] }); },
    };
    route({ method: 'GET', headers: {}, query: {}, ...req }, res);
});
const post = (route, body) => node(route, { method: 'POST', body });

/** Invented pages: only their structure is real. */
const usccbPage = (sections) => `<h2>Test day</h2><p>Lectionary: 1</p>${sections.map(([title, text]) => `<div class="content-header"><h3 class="name">${title}</h3><div class="address"><a>Test 1:1</a></div></div><div class="content-body"><p>${text}</p></div>`).join('')}`;
const vaticanPage = `<div class="section__head"><h2>Gospel of the day</h2></div><div class="section__content"><p>Invented gospel.</p></div>
    <div class="section__head"><h2>The words of the Popes</h2></div><div class="section__content"><p>Invented reflection.</p></div>`;
const chapter = JSON.stringify({ data: [{ verse: '1', text: 'Invented verse.' }] });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format();
const feed = (date) => `<rss><item><pubDate>${new Date(`${date}T09:30:00Z`).toUTCString()}</pubDate><description>Invented</description></item></rss>`;

beforeEach(() => {
    vi.stubEnv('HUGGINGFACE_API_KEY', 'hf_invented');
    for (const level of ['log', 'warn', 'error']) vi.spyOn(console, level).mockImplementation(() => {});
    source(() => { throw new Error(SECRET); });
    calendar.generateCalendar.mockReset();
    ai.chatCompletion.mockReset();
    ai.translation.mockReset();
    forgetHealth();
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it('stays inside the 12 functions of the free Vercel plan', () => {
    const functions = readdirSync('api', { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && /\.([cm]?[jt]s|go|py|rb)$/.test(file.name))
        .map((file) => `${file.parentPath}/${file.name}`.replaceAll('\\', '/'))
        .filter((path) => !path.split('/').some((part) => /^[_.]/.test(part)));
    expect(functions.length).toBeLessThanOrEqual(10);
    expect(functions).toContain('api/health.js');
});

describe('a failure says only a code', () => {
    it.each([
        ['readings', () => get(readings, { date: '122326' }), 'readings_unavailable'],
        ['vatican-reflection', () => get(vatican, { date: '2026-12-23' }), 'reflection_unavailable'],
        ['liturgy', () => { calendar.generateCalendar.mockRejectedValue(new Error(SECRET)); return node(liturgy, { query: { date: '2026-12-23' } }); }, 'calendar_unavailable'],
        ['ai-chat', () => { ai.chatCompletion.mockRejectedValue(new Error(SECRET)); return post(chat, { userPrompt: 'Invented' }); }, 'ai_unavailable'],
        ['sermon', () => { ai.chatCompletion.mockRejectedValue(new Error(SECRET)); return post(sermon, { sourceText: 'Invented' }); }, 'ai_unavailable'],
        ['translate', () => { ai.translation.mockRejectedValue(new Error(SECRET)); return post(translate, { text: 'Invented', from: 'en', to: 'es' }); }, 'translation_unavailable'],
    ])('%s', async (_, ask, error) => {
        expect(await ask()).toEqual({ status: 502, body: { error }, cache: 'no-store' });
    });

    it('a source that says no counts as a failure', async () => {
        source(() => new Response('Checking connection', { status: 403 }));
        expect(await get(readings, { date: '122326' })).toMatchObject({ status: 502, body: { error: 'readings_unavailable' } });
        expect(await get(vatican, { date: '2026-12-23' })).toMatchObject({ status: 502, body: { error: 'reflection_unavailable' } });
    });

    it.each([['ai-chat', chat, { userPrompt: 'x' }], ['sermon', sermon, { sourceText: 'x' }], ['translate', translate, { text: 'x', from: 'en', to: 'es' }]])('%s without a key', async (_, route, body) => {
        vi.stubEnv('HUGGINGFACE_API_KEY', '');
        vi.stubEnv('HUGGING_FACE_API_KEY', '');
        expect(await post(route, body)).toEqual({ status: 503, body: { error: 'ai_not_configured' }, cache: 'no-store' });
    });

    it('nowhere does a route send the words of an error', () => {
        for (const file of readdirSync('api').filter((name) => name.endsWith('.js'))) {
            const code = readFileSync(`api/${file}`, 'utf8');
            expect(code, file).not.toMatch(/\.stack\b|details:|Allow-Credentials|Allow-Origin/);
            expect(code, file).not.toMatch(/(json|stringify|fail|sendJson)\([^;]*\.message\b/);
        }
    });
});

describe('a wrong question is refused before a source is asked', () => {
    it.each([
        ['readings', readings, {}], ['readings', readings, { date: '023026' }], ['readings', readings, { date: '122326', lang: 'fr' }],
        ['vatican', vatican, {}], ['vatican', vatican, { date: '2026-12-23/../../x' }], ['vatican', vatican, { date: '2026-12-23', lang: 'xx' }],
        ['bible', bible, {}], ['bible', bible, { citation: 'a'.repeat(61) }], ['bible', bible, { citation: 'John 1', lang: 'de' }],
    ])('%s %#', async (_, route, query) => {
        expect(await get(route, query)).toMatchObject({ status: 400, body: { error: 'bad_request' } });
        expect(fetch).not.toHaveBeenCalled();
    });

    it('liturgy, sermon, translate', async () => {
        expect(await node(liturgy, { query: { date: '2026-02-30' } })).toMatchObject({ status: 400 });
        expect(await node(liturgy, { query: { date: '2026-12-23', locale: 'fr' } })).toMatchObject({ status: 400 });
        expect(await post(sermon, {})).toMatchObject({ status: 400 });
        expect(await post(translate, { text: 'x', from: 'en', to: 'fr' })).toMatchObject({ status: 400 });
        expect(await post(translate, undefined)).toMatchObject({ status: 400 });
        expect(await node(chat, {})).toMatchObject({ status: 405, body: { error: 'method_not_allowed' } });
    });

    it('every citation of the Bible plan is short enough', () => {
        const citations = biblePlan.flatMap((day) => [day.first_reading, day.second_reading, day.psalm_proverbs]).filter(Boolean);
        expect(citations.length).toBeGreaterThan(700);
        expect(Math.max(...citations.map((citation) => citation.length))).toBeLessThanOrEqual(60);
    });
});

describe('only a good answer is kept', () => {
    it('readings', async () => {
        source(() => new Response(usccbPage([['Reading I', 'Invented reading.'], ['Gospel', 'Invented gospel.']])));
        const full = await get(readings, { date: '122326' });
        expect(full).toMatchObject({ status: 200, cache: GOOD, body: { date: '122326', title: 'Test day', readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }, { title: 'Gospel' }] } });
        source(() => new Response('<h2>Test day</h2>'));
        expect(await get(readings, { date: '122326' })).toMatchObject({ status: 200, cache: 'no-store', body: { title: 'Test day', readings: [] } });
    });

    it('the Vatican page', async () => {
        source(() => new Response(vaticanPage));
        expect(await get(vatican, { date: '2026-12-23' })).toMatchObject({ status: 200, cache: GOOD, body: { readings: [{ text: 'Invented gospel.' }], reflection: { content: 'Invented reflection.' } } });
        source(() => new Response('<p>Nothing</p>'));
        expect(await get(vatican, { date: '2026-12-23' })).toMatchObject({ status: 200, cache: 'no-store' });
    });

    it('the Bible', async () => {
        source(() => new Response(chapter));
        const reply = await get(bible, { citation: 'Genesis 1-2', v: 'layout_v3' });
        expect(reply).toMatchObject({ status: 200, cache: GOOD });
        expect(reply.body.text).toBe('### Genesis Chapter 1\n\n[1] Invented verse.\n\n### Genesis Chapter 2\n\n[1] Invented verse.');
        source((url) => (url.includes('/2.json') ? new Response('', { status: 404 }) : new Response(chapter)));
        const part = await get(bible, { citation: 'Genesis 1-2' });
        expect(part).toMatchObject({ status: 200, cache: 'no-store' });
        expect(part.body.text).toContain('Text unavailable.');
    });

    it('the calendar', async () => {
        calendar.generateCalendar.mockResolvedValue({ '2026-12-23': [{ name: 'Test weekday', colorNames: ['Violet'], seasonNames: ['Advent'], rank: 'WEEKDAY', precedence: 13 }] });
        expect(await node(liturgy, { query: { date: '2026-12-23' } })).toMatchObject({ status: 200, cache: GOOD, body: { season: 'Advent', celebrations: [{ title: 'Test weekday', colour: 'violet' }] } });
        expect(await node(liturgy, { query: { date: '2026-12-24' } })).toMatchObject({ status: 200, cache: 'no-store' });
    });

    it('an answer of the AI is never kept', async () => {
        ai.chatCompletion.mockResolvedValue({ choices: [{ message: { content: 'Invented answer.' } }] });
        ai.translation.mockResolvedValue({ translation_text: 'Inventado.' });
        expect(await post(chat, { userPrompt: 'x' })).toEqual({ status: 200, body: { response: 'Invented answer.' }, cache: 'no-store' });
        expect(await post(sermon, { sourceText: 'x' })).toEqual({ status: 200, body: { response: 'Invented answer.' }, cache: 'no-store' });
        expect(await post(translate, { texts: ['a', '', 'b'], from: 'en', to: 'es' })).toEqual({ status: 200, body: { translated: ['Inventado.', '', 'Inventado.'] }, cache: 'no-store' });
        expect(await post(translate, { text: 'a', from: 'en', to: 'es' })).toMatchObject({ body: { translated: 'Inventado.' } });
    });
});

describe('health', () => {
    const allWell = (url) => {
        if (url.endsWith('.rss')) return new Response(feed(today()));
        if (url.includes('evangelizo')) return new Response('Invented gospel, long enough to be one. '.repeat(3));
        if (url.includes('vaticannews')) return new Response(vaticanPage);
        if (url.includes('usccb.org')) return new Response(usccbPage([['Reading I', 'Invented.'], ['Lectura I', 'Inventada.'], ['Gospel', 'Invented.'], ['Evangelio', 'Inventado.']]));
        return new Response(chapter);
    };
    const reasons = ({ body }) => Object.fromEntries(body.sources.filter(({ ok }) => ok === false).map(({ id, reason }) => [id, reason]));

    it('lists every source in both languages', async () => {
        source(allWell);
        const reply = await get(health, {});
        expect(reply).toMatchObject({ status: 200, cache: 'public, s-maxage=600' });
        expect(Object.keys(reply.body)).toEqual(['checkedAt', 'sources']);
        expect(reply.body.sources.map(({ id }) => id)).toEqual([
            ...['usccb-page', 'usccb-feed', 'evangelizo', 'vatican-news', 'bible'].flatMap((id) => [`${id}-en`, `${id}-es`]), 'ai-hugging-face',
        ]);
        expect(reasons(reply)).toEqual({});
        expect(reply.body.sources[0]).toEqual({ id: 'usccb-page-en', ok: true, ms: expect.any(Number) });
    });

    it.each([
        ['a source that says no', (url) => (url.endsWith('lecturas.rss') ? new Response('', { status: 403 }) : allWell(url)), { 'usccb-feed-es': 'http_403' }],
        ['a page without readings', (url) => (/usccb.*cfm/.test(url) ? new Response('<h2>Test day</h2>') : allWell(url)), { 'usccb-page-en': 'empty', 'usccb-page-es': 'empty' }],
        ['an old feed', (url) => (url.endsWith('readings.rss') ? new Response(feed('2026-01-05')) : allWell(url)), { 'usccb-feed-en': 'wrong_date' }],
        ['a help page in place of the gospel', (url) => (url.includes('evangelizo') ? new Response('Reader Evangelizo. '.repeat(20)) : allWell(url)), { 'evangelizo-en': 'empty', 'evangelizo-es': 'empty' }],
        ['a lost connection', (url) => { if (url.includes('jsdelivr')) throw new TypeError(SECRET); return allWell(url); }, { 'bible-en': 'network' }],
    ])('%s', async (_, reply, expected) => {
        source(reply);
        expect(reasons(await get(health, {}))).toEqual(expected);
    });

    it('says whether the AI has a key, without using it or showing it', async () => {
        source(allWell);
        const aiOf = (reply) => reply.body.sources.at(-1);
        const reply = await get(health, {});
        expect(aiOf(reply)).toEqual({ id: 'ai-hugging-face', ok: null, ms: 0, reason: 'not_checked' });
        expect(JSON.stringify(reply)).not.toMatch(/hf_|KEY/);
        vi.stubEnv('HUGGINGFACE_API_KEY', '');
        vi.stubEnv('HUGGING_FACE_API_KEY', '');
        forgetHealth();
        expect(aiOf(await get(health, {}))).toEqual({ id: 'ai-hugging-face', ok: false, ms: 0, reason: 'not_configured' });
        expect(ai.chatCompletion).not.toHaveBeenCalled();
    });

    it('asks the sources at most once in 10 minutes', async () => {
        source(allWell);
        await get(health, {});
        const asked = fetch.mock.calls.length;
        await get(health, { again: '1' });
        expect(fetch).toHaveBeenCalledTimes(asked);
    });
});
