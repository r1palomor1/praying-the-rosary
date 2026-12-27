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
import { forgetFailures } from './chain.js';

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
const saved = (name) => readFileSync(`src/test/fixtures/readings/${name}`, 'utf8');
const vaticanPage = `<div class="section__head"><h2>Gospel of the day</h2></div><div class="section__content"><p>Invented gospel.</p></div>
    <div class="section__head"><h2>The words of the Popes</h2></div><div class="section__content"><p>Invented reflection.</p></div>`;
const chapter = JSON.stringify({ data: [{ verse: '1', text: 'Invented verse.' }] });
/** The day of the saved examples, in the evening in New York. */
const SUNDAY = '2026-12-27';
const NOW = new Date(`${SUNDAY}T23:00:00Z`);

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    forgetFailures();
    vi.stubEnv('HUGGINGFACE_API_KEY', 'hf_invented');
    for (const level of ['log', 'warn', 'error']) vi.spyOn(console, level).mockImplementation(() => {});
    source(() => { throw new Error(SECRET); });
    calendar.generateCalendar.mockReset();
    ai.chatCompletion.mockReset();
    ai.translation.mockReset();
    forgetHealth();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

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
        ['readings', () => node(readings, { query: { date: '122326' } }), 'readings_unavailable'],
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
        expect(await node(readings, { query: { date: '122326' } })).toMatchObject({ status: 502, body: { error: 'readings_unavailable' } });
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
        ['vatican', vatican, {}], ['vatican', vatican, { date: '2026-12-23/../../x' }], ['vatican', vatican, { date: '2026-12-23', lang: 'xx' }],
        ['bible', bible, {}], ['bible', bible, { citation: 'a'.repeat(61) }], ['bible', bible, { citation: 'John 1', lang: 'de' }],
    ])('%s %#', async (_, route, query) => {
        expect(await get(route, query)).toMatchObject({ status: 400, body: { error: 'bad_request' } });
        expect(fetch).not.toHaveBeenCalled();
    });

    it('readings, liturgy, sermon, translate', async () => {
        for (const query of [{}, { date: '023026' }, { date: '122326', lang: 'fr' }, { date: ['2026-12-23', '2026-12-24'] }]) {
            expect(await node(readings, { query })).toMatchObject({ status: 400, body: { error: 'bad_request' } });
        }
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
        source(() => new Response(saved('usccb-en.rss')));
        for (const date of ['122726', SUNDAY]) {
            const full = await node(readings, { query: { date } });
            expect(full).toMatchObject({ status: 200, cache: GOOD, body: {
                date: '122726', source: 'https://bible.usccb.org/bible/readings/122726.cfm', title: 'The Holy Family of Jesus, Mary and Joseph', lectionary: '',
                v2: { date: SUNDAY, lang: 'en', complete: true, source: { id: 'usccb-feed', name: 'USCCB' } },
            } });
            // What the app of today reads
            expect(full.body.readings.map(({ title, citation }) => [title, citation])).toEqual([
                ['Reading I', 'Sirach 3:2-6, 12-14'], ['Responsorial Psalm', 'Psalm 128:1-2, 3, 4-5'], ['Reading II', 'Colossians 3:12-21'], ['Alleluia', 'Colossians 3:15a, 16a'], ['Gospel', 'Luke 2:22-40'],
            ]);
            expect(Object.keys(full.body.readings[0])).toEqual(['title', 'citation', 'text']);
        }
    });

    it('readings without a psalm are kept for five minutes only', async () => {
        source((url) => (url.includes('vaticannews') ? new Response(saved('vatican-en.html')) : new Response('', { status: 503 })));
        expect(await node(readings, { query: { date: SUNDAY } })).toMatchObject({ status: 200, cache: 'public, s-maxage=300', body: { v2: { complete: false, source: { name: 'Vatican News' } } } });
    });

    it('the Vatican page', async () => {
        source(() => new Response(vaticanPage));
        expect(await get(vatican, { date: '2026-12-23' })).toMatchObject({ status: 200, cache: GOOD, body: { readings: [{ text: 'Invented gospel.' }], reflection: { content: 'Invented reflection.' } } });
        source(() => new Response('<h2>Menu</h2><p>Nothing</p>'));
        expect(await get(vatican, { date: '2026-12-23' })).toEqual({ status: 200, cache: 'no-store', body: { readings: [], reflection: null } });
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
        const lang = /lecturas|lang=SP|\/es\//.test(url) ? 'es' : 'en';
        if (url.endsWith('.rss')) return new Response(saved(`usccb-${lang}.rss`));
        if (url.includes('evangelizo')) return new Response(saved(url.includes('type=all') ? `evangelizo-${lang}.txt` : 'evangelizo-gospel.txt'));
        return new Response(url.includes('vaticannews') ? saved(`vatican-${lang}.html`) : chapter);
    };
    const reasons = ({ body }) => Object.fromEntries(body.sources.filter(({ ok }) => ok === false).map(({ id, reason }) => [id, reason]));

    it('lists every source in both languages', async () => {
        source(allWell);
        const reply = await node(health, {});
        expect(reply).toMatchObject({ status: 200, cache: 'public, s-maxage=600' });
        expect(Object.keys(reply.body)).toEqual(['checkedAt', 'sources']);
        expect(reply.body.sources.map(({ id }) => id)).toEqual([
            ...['usccb-feed', 'evangelizo', 'vatican-news', 'bible'].flatMap((id) => [`${id}-en`, `${id}-es`]), 'ai-hugging-face',
        ]);
        expect(reasons(reply)).toEqual({});
        expect(reply.body.sources[0]).toEqual({ id: 'usccb-feed-en', ok: true, ms: expect.any(Number) });
    });

    it.each([
        ['a source that says no', (url) => (url.endsWith('lecturas.rss') ? new Response('', { status: 403 }) : allWell(url)), { 'usccb-feed-es': 'http_403' }],
        ['the bot check in place of the feed', (url) => (url.endsWith('.rss') ? new Response(saved('bot-check.html')) : allWell(url)), { 'usccb-feed-en': 'empty', 'usccb-feed-es': 'empty' }],
        ['an old feed', (url) => (url.endsWith('readings.rss') ? new Response(saved('usccb-en.rss').replace('27 Dec', '17 Dec')) : allWell(url)), { 'usccb-feed-en': 'wrong_date' }],
        ['a help page in place of the readings', (url) => (url.includes('evangelizo') ? new Response(saved('evangelizo-help.html')) : allWell(url)), { 'evangelizo-en': 'empty', 'evangelizo-es': 'empty' }],
        ['a lost connection', (url) => { if (url.includes('jsdelivr')) throw new TypeError(SECRET); return allWell(url); }, { 'bible-en': 'network' }],
    ])('%s', async (_, reply, expected) => {
        source(reply);
        expect(reasons(await node(health, {}))).toEqual(expected);
    });

    it('until five in the morning in New York it asks for the day before', async () => {
        source(allWell);
        vi.setSystemTime(new Date('2026-12-28T09:00:00Z'));
        expect(reasons(await node(health, {}))).toEqual({});
        forgetHealth();
        vi.setSystemTime(new Date('2026-12-28T10:30:00Z'));
        expect(reasons(await node(health, {}))).toEqual({ 'usccb-feed-en': 'wrong_date', 'usccb-feed-es': 'wrong_date' });
    });

    it('says whether the AI has a key, without using it or showing it', async () => {
        source(allWell);
        const aiOf = (reply) => reply.body.sources.at(-1);
        const reply = await node(health, {});
        expect(aiOf(reply)).toEqual({ id: 'ai-hugging-face', ok: null, ms: 0, reason: 'not_checked' });
        expect(JSON.stringify(reply)).not.toMatch(/hf_|KEY/);
        vi.stubEnv('HUGGINGFACE_API_KEY', '');
        vi.stubEnv('HUGGING_FACE_API_KEY', '');
        forgetHealth();
        expect(aiOf(await node(health, {}))).toEqual({ id: 'ai-hugging-face', ok: false, ms: 0, reason: 'not_configured' });
        expect(ai.chatCompletion).not.toHaveBeenCalled();
    });

    it('asks the sources at most once in 10 minutes', async () => {
        source(allWell);
        await node(health, {});
        const asked = fetch.mock.calls.length;
        await node(health, { query: { again: '1' } });
        expect(fetch).toHaveBeenCalledTimes(asked);
    });
});
