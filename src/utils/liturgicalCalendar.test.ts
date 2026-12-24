import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LITURGICAL_DAY_KEY } from '../data-safety/keyRegistry';

const TODAY = '2026-12-23';
const answer = (title = 'A feast') => ({
    date: TODAY, season: 'Advent', season_week: 4, weekday: 'Wednesday', celebrations: [{ title, colour: 'white', rank: 'FEAST', rank_num: 5 }],
});
const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

/** A new copy each time: what was asked before is remembered in the module. */
const loadModule = async () => {
    vi.resetModules();
    return import('./liturgicalCalendar');
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 10));
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the season without the server', () => {
    /** The first day of each season in each year, from the calendar the server uses (romcal, General Roman Calendar). */
    const FIRST_DAYS: Record<number, [lent: string, easter: string, afterEaster: string, advent: string, afterChristmas: string]> = {
        2024: ['02-14', '03-31', '05-20', '12-01', '01-08'],
        2025: ['03-05', '04-20', '06-09', '11-30', '01-13'],
        2026: ['02-18', '04-05', '05-25', '11-29', '01-12'],
        2027: ['02-10', '03-28', '05-17', '11-28', '01-11'],
        2028: ['03-01', '04-16', '06-05', '12-03', '01-10'],
        2029: ['02-14', '04-01', '05-21', '12-02', '01-08'],
    };

    it('is the same as the server says, on every day of six years', async () => {
        const { getFallbackLiturgicalData } = await loadModule();
        for (const [year, [lent, easter, afterEaster, advent, afterChristmas]] of Object.entries(FIRST_DAYS)) {
            for (const day = new Date(Number(year), 0, 1, 12); day.getFullYear() === Number(year); day.setDate(day.getDate() + 1)) {
                const { date, season, celebrations } = getFallbackLiturgicalData(day, 'en');
                const monthDay = date.slice(5);
                const expected =
                    monthDay < afterChristmas || monthDay >= '12-25' ? ['christmas_time', 'white']
                    : monthDay >= advent ? ['advent', 'violet']
                    : monthDay >= lent && monthDay < easter ? ['lent', 'violet']
                    : monthDay >= easter && monthDay < afterEaster ? ['easter_time', 'white']
                    : ['ordinary_time', 'green'];
                expect([season, celebrations[0].colour], date).toEqual(expected);
            }
        }
    });

    it('is right at any hour, and leaves the name of the day empty', async () => {
        const { getFallbackLiturgicalData } = await loadModule();
        for (const hour of [0, 23]) {
            const day = getFallbackLiturgicalData(new Date(2026, 10, 29, hour, 30), 'es');
            expect(day).toMatchObject({ date: '2026-11-29', season: 'advent', weekday: 'domingo' });
            expect(day.celebrations[0].title).toBe('');
        }
        expect(getFallbackLiturgicalData(new Date(2026, 10, 28, 23, 30), 'es').season).toBe('ordinary_time');
    });
});

describe('asking the server', () => {
    it('everyone who asks for the same day shares one request', async () => {
        const { requestLiturgicalDay } = await loadModule();
        const fetch = vi.fn(() => reply(answer()));
        vi.stubGlobal('fetch', fetch);
        const days = await Promise.all([requestLiturgicalDay(TODAY, 'en'), requestLiturgicalDay(TODAY, 'en')]);
        await requestLiturgicalDay(TODAY, 'en');
        expect(days[0].celebrations[0].title).toBe('A feast');
        expect(fetch).toHaveBeenCalledTimes(1);

        await requestLiturgicalDay(TODAY, 'es');
        await requestLiturgicalDay('2026-12-24', 'en');
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('gives up after six seconds, and asks again the next time', async () => {
        const { fetchLiturgicalDay, requestLiturgicalDay } = await loadModule();
        vi.stubGlobal('fetch', (_: string, { signal }: RequestInit) => new Promise((_resolve, reject) => {
            signal!.addEventListener('abort', () => reject(new Error('aborted')));
        }));
        const day = fetchLiturgicalDay(new Date(), 'en');
        const settled = vi.fn();
        day.then(settled);
        await vi.advanceTimersByTimeAsync(5900);
        expect(settled).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(200);
        expect(await day).toMatchObject({ season: 'advent', celebrations: [{ title: '' }] });

        vi.stubGlobal('fetch', () => reply(answer()));
        expect((await requestLiturgicalDay(TODAY, 'en')).celebrations[0].title).toBe('A feast');
    });

    it('only today is saved, and used without a connection for this day and language only', async () => {
        vi.stubGlobal('fetch', () => reply(answer('Saved feast')));
        const online = await loadModule();
        await online.requestLiturgicalDay('2026-12-24', 'en');
        expect(localStorage.getItem(LITURGICAL_DAY_KEY)).toBeNull();
        await online.requestLiturgicalDay(TODAY, 'en');

        const { offlineLiturgicalDay } = await loadModule();
        expect(offlineLiturgicalDay(TODAY, 'en').celebrations[0].title).toBe('Saved feast');
        expect(offlineLiturgicalDay(TODAY, 'es').celebrations[0].title).toBe('');
        expect(offlineLiturgicalDay('2026-12-24', 'en').celebrations[0].title).toBe('');
    });

    it.each([
        ['an error', () => reply({ error: 'no' }, 500)],
        ['an answer without a feast', () => reply({ date: TODAY, season: 'Advent', celebrations: [] })],
        ['something else', () => reply('<html>')],
        ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ])('%s: the season is shown, and nothing is saved', async (_, fetch) => {
        vi.stubGlobal('fetch', fetch);
        const { fetchLiturgicalDay } = await loadModule();
        expect(await fetchLiturgicalDay(new Date(), 'en')).toMatchObject({ date: TODAY, season: 'advent', celebrations: [{ title: '', colour: 'violet' }] });
        expect(localStorage.getItem(LITURGICAL_DAY_KEY)).toBeNull();
    });

    it('a damaged saved day is not used', async () => {
        const { offlineLiturgicalDay } = await loadModule();
        for (const saved of ['{', 'null', '[]', JSON.stringify({ asked: `${TODAY}|en`, day: { date: TODAY } })]) {
            localStorage.setItem(LITURGICAL_DAY_KEY, saved);
            expect(offlineLiturgicalDay(TODAY, 'en').season, saved).toBe('advent');
        }
    });
});
