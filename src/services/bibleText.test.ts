import { beforeEach, describe, expect, it, vi } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { installFakeBible } from '../test/fakeBible';
import { plainText } from '../utils/biblePassage';

let internet: ReturnType<typeof installFakeBible>;
let service: typeof import('./bibleText');
const books = (urls: Iterable<string>) => [...urls].map((url) => url.slice('/bible/v1/'.length, -'.json'.length));

/** The app is opened again: what is on the device is still there. */
const openAgain = async () => {
    vi.resetModules();
    service = await import('./bibleText');
};

beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    internet = installFakeBible();
    await openAgain();
    return () => {
        vi.restoreAllMocks();
        vi.useRealTimers();
        localStorage.clear();
        Reflect.deleteProperty(navigator, 'connection');
    };
});

describe('a passage', () => {
    it('has its chapters, with paragraphs and headings', async () => {
        const [psalm] = await service.getPassage('Psalm 23', 'es');
        expect(psalm.title).toBe('Salmos 23');
        expect(psalm.paragraphs.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['heading', 'poetry']));
        expect((await service.getPassage('Luke 20-22:38', 'en')).map(({ title }) => title)).toEqual(['Luke 20', 'Luke 21', 'Luke 22:1-38']);
        expect((await service.getPassage('2 John, 3 John', 'es')).map(({ title }) => title)).toEqual(['2 Juan 1', '3 Juan 1']);
    });

    it('every reading of the year, in both languages, has words', async () => {
        const citations = new Set(biblePlan.flatMap((day) => [day.first_reading, day.second_reading, day.psalm_proverbs]).filter((citation) => citation !== null));
        for (const language of ['en', 'es'] as const) for (const citation of citations) {
            for (const { paragraphs } of await service.getPassage(citation, language)) expect(plainText(paragraphs), citation).toMatch(/\[\d+\] .*\p{L}{2}/su);
        }
    }, 30_000);

    it('a book is fetched once, and stays on the device', async () => {
        await Promise.all([service.getPassage('Genesis 1', 'en'), service.getPassage('Genesis 2-3', 'en')]);
        expect(books(internet.asked)).toEqual(['en/GEN']);
        internet.state.answer = () => 'offline';
        await openAgain();
        expect((await service.getPassage('Genesis 50', 'en'))[0].title).toBe('Genesis 50');
        expect(books(internet.kept.keys())).toEqual(['en/GEN']);
    });

    it('what goes wrong has a reason, and is never a text', async () => {
        await expect(service.getPassage('Genesis 51', 'en')).rejects.toMatchObject({ reason: 'unknown' });
        await expect(service.getPassage('Genesis 1:99', 'en')).rejects.toMatchObject({ reason: 'unknown' });
        for (const answer of ['offline', 'missing', 'start page', 'damaged'] as const) {
            internet.state.answer = () => answer;
            await expect(service.getPassage('Exodus 1', 'en'), answer).rejects.toMatchObject({ reason: 'not-loaded' });
            expect(books(internet.kept.keys()), 'what is broken does not stay').not.toContain('en/EXO');
        }
        internet.state.answer = () => 'ok';
        expect((await service.getPassage('Exodus 1', 'en'))[0].title).toBe('Exodus 1');
    });

    it('works in a browser without a store', async () => {
        vi.stubGlobal('caches', undefined);
        expect((await service.getPassage('Jude', 'en'))[0].title).toBe('Jude 1');
    });
});

describe('the days ahead', () => {
    const TODAY = '2026-12-23';
    /** The books of these days of the plan. */
    const keep = async (language: 'en' | 'es' = 'en') => (await import('./bibleWeek')).keepWeekOfBible(language);
    const open = async (day: number, language: 'en' | 'es' = 'en') => {
        const plan = biblePlan[day - 1];
        for (const citation of [plan.first_reading, plan.second_reading, plan.psalm_proverbs]) if (citation) await service.getPassage(citation, language);
    };
    beforeEach(() => void vi.useFakeTimers({ now: new Date(`${TODAY}T10:00:00`), toFake: ['Date'] }));

    it('the readings of today and of the next seven days open without internet, if the app was used before', async () => {
        for (const [start, day] of [['2026-12-23', 1], ['2026-02-01', 1], ['2027-01-05', 1]] as const) {
            localStorage.setItem('bible_start_date', start);
            for (const language of ['en', 'es'] as const) {
                internet.state.answer = () => 'ok';
                await keep(language);
                internet.state.answer = () => 'offline';
                await openAgain();
                for (let ahead = 0; ahead <= 7; ahead++) await open(day + ahead, language);
            }
        }
    });

    it('begins at the first day that was not read, and asks for nothing twice', async () => {
        localStorage.setItem('bible_start_date', '2026-01-01');
        localStorage.setItem('bible_completed_days', JSON.stringify(Array.from({ length: 319 }, (_, index) => index + 1)));
        await keep();
        const { length } = internet.asked;
        expect(books(internet.kept.keys())).toEqual(expect.arrayContaining(['en/LUK', 'en/ACT', 'en/ROM', 'en/PRO']));
        expect(length).toBeLessThan(8);
        await keep();
        expect(internet.asked).toHaveLength(length);
    });

    it('nothing is fetched for someone who does not read the Bible in a year, or has finished', async () => {
        await keep();
        localStorage.setItem('bible_start_date', '2025-10-01');
        localStorage.setItem('bible_completed_days', JSON.stringify(Array.from({ length: 365 }, (_, index) => index + 1)));
        await keep();
        expect(internet.asked).toEqual([]);
    });

    it.each([{ saveData: true }, { type: 'cellular' }])('nothing is fetched with %j', async (connection) => {
        Object.defineProperty(navigator, 'connection', { value: connection, configurable: true });
        localStorage.setItem('bible_start_date', TODAY);
        await keep();
        expect(internet.asked).toEqual([]);
    });

    it('without internet it gives up at once', async () => {
        internet.state.answer = () => 'offline';
        localStorage.setItem('bible_start_date', TODAY);
        await keep();
        expect(internet.asked).toHaveLength(1);
    });
});

it('the whole Bible is downloaded, read without internet, and removed again', async () => {
    const { offlineBible } = service;
    await offlineBible.look('es');
    expect(offlineBible.stateOf('es')).toMatchObject({ status: 'incomplete', kept: 0, total: 73 });
    expect(offlineBible.stateOf('es').bytes).toBeGreaterThan(5_000_000);
    await offlineBible.download('es');
    expect(offlineBible.stateOf('es')).toMatchObject({ status: 'complete', kept: 73 });
    internet.state.answer = () => 'offline';
    for (const citation of ['Revelation 22', 'Tobit 1', 'Esther 4, 14']) await service.getPassage(citation, 'es');
    internet.state.answer = () => 'ok';
    await offlineBible.remove('es');
    expect(internet.kept.size).toBe(0);
    expect(offlineBible.stateOf('es').status).toBe('incomplete');
}, 20_000);
