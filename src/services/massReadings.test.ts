import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseMassCitation } from '../utils/bibleRefs';
import { citationForVoice } from '../utils/citationForVoice';
import { hasWords } from '../utils/bibleReadings';
import { addDays } from '../utils/dates';

type Day = [string, string][];
const YEARS = ['2026', '2027'];
const listOf = (year: string) => JSON.parse(readFileSync(`public/readings/v1/${year}.json`, 'utf8')) as Record<string, Day>;

/** The files of the app are there; the server answers with `api`, or not at all. */
let api: unknown;
let blocked: RegExp;
beforeEach(() => {
    vi.resetModules();
    vi.useRealTimers();
    localStorage.clear();
    api = undefined;
    blocked = /^$/;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('caches', undefined);
    vi.stubGlobal('fetch', vi.fn(async (address: string) => {
        if (address.includes('/api/')) {
            if (api === undefined) throw new TypeError('Failed to fetch');
            return Response.json(api);
        }
        const path = `public${new URL(address, 'http://localhost').pathname}`;
        if (blocked.test(path) || !existsSync(path)) throw new TypeError('Failed to fetch');
        return new Response(readFileSync(path));
    }));
});
const load = async (date: string, language: 'en' | 'es' = 'en') => (await import('./massReadings')).loadReadings(date, language);

describe('the list of the passages', () => {
    it.each(YEARS)('%s has every day, each with a first reading, a psalm and a Gospel at the end', (year) => {
        const list = listOf(year);
        const days = Array.from({ length: 365 }, (_, index) => addDays(`${year}-01-01`, index).slice(5));
        expect(Object.keys(list)).toEqual(days);
        for (const [day, readings] of Object.entries(list)) {
            expect(readings[0][0], day).toBe('first');
            expect(readings[1][0], day).toBe('psalm');
            expect(readings.at(-1)![0], day).toBe('gospel');
            expect(readings.at(-1)![1], day).toMatch(/^(Matthew|Mark|Luke|John) /);
            // Only the Easter Vigil has more than four
            expect(readings.length > 4, day).toBe(`${year}-${day}` === '2026-04-04' || `${year}-${day}` === '2027-03-27');
        }
    });

    it('has the licence of the list with it', () => expect(readFileSync('public/readings/v1/licence.txt', 'utf8')).toMatch(/MIT License[\s\S]*cpbjr/));
});

describe('without the server', () => {
    it.each(['en', 'es'] as const)('every day of both years has its whole text, and every citation can be said (%s)', async (language) => {
        for (const year of YEARS) for (const [day, listed] of Object.entries(listOf(year))) {
            const loaded = await load(`${year}-${day}`, language);
            expect(loaded?.fromOurBible).toBe('all');
            expect(loaded!.readings).toHaveLength(listed.length);
            expect(loaded!.v2!.readings).toHaveLength(listed.length);
            loaded!.readings.forEach(({ title, citation, text }, index) => {
                const about = `${year}-${day} ${listed[index][1]}`;
                expect(title, about).toBeTruthy();
                expect(text, about).not.toMatch(/undefined|null/);
                for (const ref of parseMassCitation(listed[index][1])) {
                    if (ref.fromVerse) expect(text, `${about}, ${language}`).toContain(`[${ref.fromVerse}]`);
                    if (ref.toVerse) expect(text, `${about}, ${language}`).toContain(`[${ref.toVerse}]`);
                }
                expect(citationForVoice(citation!, language), about).toMatch(language === 'es' ? /versículos? \d/ : /verses? \d/);
            });
        }
    }, 60_000);

    it('writes the citations as each language does', async () => {
        const [en, es] = [await load('2026-12-30'), await load('2026-12-30', 'es')];
        expect(en!.readings.map(({ title, citation }) => `${title}: ${citation}`)).toEqual(['Reading I: 1 John 2:12-17', 'Responsorial Psalm: Psalm 96:7-8a, 8b-9, 10', 'Gospel: Luke 2:36-40']);
        expect(es!.readings.map(({ title, citation }) => `${title}: ${citation}`)).toEqual(['Primera Lectura: 1 Juan 2, 12-17', 'Salmo Responsorial: Salmo 96, 7-8a. 8b-9. 10', 'Evangelio: Lucas 2, 36-40']);
        expect(en!.v2!.source.name).toBe('World English Bible');
        expect(es!.v2!.source.name).toBe('Santa Biblia libre');
    });

    it('verse 8 of Psalm 96 comes once, though the Mass reads its two halves apart', async () => {
        expect((await load('2026-12-30'))!.readings[1].text.match(/\[8\]/g)).toHaveLength(1);
    });

    it('the Easter Vigil has its seven readings, the Epistle and the Gospel', async () => {
        const { readings } = (await load('2027-03-27'))!;
        expect(readings.filter(({ title }) => title !== 'Responsorial Psalm').map(({ title }) => title)).toEqual(['Reading I', 'Reading II', 'Third Reading', 'Fourth Reading', 'Fifth Reading', 'Sixth Reading', 'Seventh Reading', 'Epistle', 'Gospel']);
        expect(readings).toHaveLength(17);
    });

    it('a book that is not on the device is missing, and the others are there', async () => {
        blocked = /PSA/;
        const { readings } = (await load('2026-12-30'))!;
        expect(readings.map(({ text }) => hasWords(text))).toEqual([true, false, true]);
    });

    it.each([['without any book', /bible/], ['without the list', /readings/]])('%s there are no readings', async (_, pattern) => {
        blocked = pattern;
        expect(await load('2026-12-30')).toBeNull();
        // The list is asked for again once it can be there
        blocked = /^$/;
        expect(await load('2026-12-30')).not.toBeNull();
    });

    it('a year that is not in the app has none', async () => expect(await load('2031-01-01')).toBeNull());
});

describe('with the server', () => {
    const answer = (complete: boolean) => ({
        title: 'Test day', readings: [{ title: 'Reading I', citation: '1 John 2:12-17', text: 'Invented reading.' }, { title: 'Gospel', citation: 'Luke 2:36-40', text: 'Invented gospel.' }],
        v2: { source: { name: 'Vatican News', url: 'x', copyright: 'y' }, complete, readings: [{ alternatives: [{ citation: 'a', text: 'b' }] }, { alternatives: [] }] },
    });

    it('its text is shown as it comes', async () => {
        api = answer(true);
        expect(await load('2026-12-30')).toEqual(api);
    });

    it('a psalm that it does not have is put in after the first reading', async () => {
        api = answer(false);
        const day = (await load('2026-12-30'))!;
        expect(day.fromOurBible).toBe('psalm');
        expect(day.readings.map(({ title }) => title)).toEqual(['Reading I', 'Responsorial Psalm', 'Gospel']);
        expect(day.v2!.readings.map(({ alternatives }) => alternatives.length)).toEqual([1, 0, 0]);
        expect(day.v2!.source.name).toBe('Vatican News');
        blocked = /PSA/;
        vi.resetModules();
        expect(await load('2026-12-30')).toEqual(api);
    });

    it('an answer without a text is no answer', async () => {
        api = { title: 'x', readings: [] };
        expect((await load('2026-12-30'))!.fromOurBible).toBe('all');
    });
});

describe('the days ahead', () => {
    const keep = async () => {
        const store = new Map<string, Response>();
        vi.stubGlobal('caches', { open: async () => ({ match: async (url: string) => store.get(url)?.clone(), put: async (url: string, response: Response) => void store.set(url, response), delete: async (url: string) => store.delete(url), keys: async () => [] }) });
        vi.useFakeTimers({ now: new Date('2026-12-30T10:00:00'), toFake: ['Date'] });
        await (await import('./massReadings')).keepWeekOfReadings('en');
        return [...store.keys()].map((url) => /([0-9A-Z]{3})\.json/.exec(url)![1]);
    };

    it('their books are kept for someone who reads Daily Readings, also over the new year', async () => {
        localStorage.setItem('dailyReadings_completed_2026-12-29', '["usccb-0"]');
        const kept = await keep();
        const needed = Array.from({ length: 8 }, (_, ahead) => addDays('2026-12-30', ahead)).flatMap((date) => listOf(date.slice(0, 4))[date.slice(5)].flatMap(([, citation]) => parseMassCitation(citation).map(({ book }) => book)));
        expect(new Set(kept)).toEqual(new Set(needed));
    });

    it('nothing is fetched for someone who never opened them', async () => expect(await keep()).toEqual([]));
});
