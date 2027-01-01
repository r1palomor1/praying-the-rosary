import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { resolve: (value: unknown) => void; reject: (error: Error) => void; signal?: AbortSignal; route: string; date: string };
const server = vi.hoisted(() => ({ asked: [] as Answer[], saved: new Map<string, unknown>(), ours: null as unknown }));
vi.mock('../services/apiClient', () => ({
    apiGet: (route: string, { date }: { date: string }, { signal }: { signal?: AbortSignal } = {}) =>
        new Promise((resolve, reject) => { server.asked.push({ resolve, reject, signal, route, date }); signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))); }),
}));
vi.mock('./savedDays', () => ({
    getSaved: async (kind: string, date: string, language: string) => server.saved.get(`${kind}|${date}|${language}`) ?? null,
    saveCopy: async (kind: string, date: string, language: string, value: unknown) => void server.saved.set(`${kind}|${date}|${language}`, { value, savedAt: 1 }),
}));
vi.mock('../services/massReadings', async (original) => ({ ...await original<object>(), loadFromOurBible: async () => server.ours }));
const { useDailyReadings } = await import('./useDailyReadings');

const DATE = '2027-01-12';
const READINGS = { title: 'Test day', readings: [{ title: 'Gospel', citation: 'Test 1:1', text: 'Invented.' }] };
const OURS = { readings: [{ title: 'Gospel', citation: 'Test 1:1', text: 'Invented, ours.' }], fromOurBible: 'all' };
const REFLECTION = { reflection: { title: 'Popes', content: 'Invented words.' } };
const ask = (route: string, date = '') => server.asked.filter((one) => one.route === route && one.date.includes(date)).at(-1)!;

let root: Root;
const result = {} as { current: ReturnType<typeof useDailyReadings> };
function Screen({ date, isInUse }: { date: string; isInUse: boolean }) {
    const readings = useDailyReadings(date, 'en', isInUse);
    useEffect(() => { result.current = readings; });
    return null;
}
const show = (date: string, isInUse = false) => act(async () => root.render(<Screen date={date} isInUse={isInUse} />));
const open = async (date = DATE) => {
    root = createRoot(document.createElement('div'));
    await show(date);
    return { result, rerender: ({ date }: { date: string }) => show(date) };
};
/** Until what is saved was looked up. */
const waitFor = (check: () => unknown) => act(async () => { await vi.waitFor(check); });

beforeEach(() => {
    server.asked = [];
    server.saved.clear();
    server.ours = null;
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the texts of a day', () => {
    it('are asked for at the same time, and each is shown when it comes', async () => {
        const { result } = await open();
        expect(server.asked.map(({ route }) => route).sort()).toEqual(['readings', 'vatican-reflection']);
        expect(result.current).toMatchObject({ isLoading: true, day: null, reflection: null });
        await act(async () => ask('vatican-reflection').resolve(REFLECTION));
        expect(result.current).toMatchObject({ isLoading: true, reflection: { title: 'Popes' } });
        await act(async () => ask('readings').resolve(READINGS));
        expect(result.current).toMatchObject({ isLoading: false, day: { title: 'Test day' }, savedAt: null });
    });

    it('one that fails does not hide the other', async () => {
        const { result } = await open();
        await act(async () => ask('vatican-reflection').reject(new Error('x')));
        await act(async () => ask('readings').resolve(READINGS));
        expect(result.current).toMatchObject({ day: { title: 'Test day' }, reflection: null, isReflectionMissing: true });
    });

    it('another date: the old request ends, and a late answer does not replace the new day', async () => {
        const { result, rerender } = await open();
        const old = ask('readings');
        await rerender({ date: '2027-01-13' });
        expect(old.signal?.aborted).toBe(true);
        expect(result.current).toMatchObject({ isLoading: true, day: null });
        await act(async () => ask('readings', '011327').resolve({ ...READINGS, title: 'New day' }));
        await act(async () => old.resolve(READINGS));
        expect(result.current.day?.title).toBe('New day');
    });

    it('a saved copy is there at once, and is only called a copy when the server does not answer', async () => {
        server.saved.set(`readings|${DATE}|en`, { value: READINGS, savedAt: 42 });
        const { result } = await open();
        await waitFor(() => expect(result.current.day?.title).toBe('Test day'));
        expect(result.current).toMatchObject({ isLoading: false, savedAt: null });
        await act(async () => ask('readings').reject(new Error('offline')));
        await waitFor(() => expect(result.current.savedAt).toBe(42));
        expect(result.current.day?.title).toBe('Test day');
    });

    it('what came from the server is saved', async () => {
        await open();
        await act(async () => { ask('readings').resolve(READINGS); ask('vatican-reflection').resolve(REFLECTION); });
        await waitFor(() => expect([...server.saved.keys()].sort()).toEqual([`readings|${DATE}|en`, `reflection|${DATE}|en`]));
    });

    it('Try again asks once more, and the page stays as it is meanwhile', async () => {
        const { result } = await open();
        await act(async () => { ask('readings').reject(new Error('x')); ask('vatican-reflection').resolve(REFLECTION); });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.day).toBeNull();
        await act(async () => result.current.reload());
        expect(result.current).toMatchObject({ isReloading: true, isLoading: false, reflection: { title: 'Popes' } });
        await act(async () => ask('readings').resolve(READINGS));
        await waitFor(() => expect(result.current).toMatchObject({ isReloading: false, day: { title: 'Test day' } }));
    });
});

describe('a server that is slow', () => {
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    beforeEach(() => {
        vi.useFakeTimers();
        server.ours = OURS;
    });

    it('after 4 seconds our Bible is shown, and the official text takes its place', async () => {
        const { result } = await open();
        await wait(3900);
        expect(result.current).toMatchObject({ isLoading: true, day: null, isLate: false });
        await wait(200);
        expect(result.current).toMatchObject({ isLoading: false, day: OURS, isLate: true });
        await act(async () => ask('readings').resolve(READINGS));
        expect(result.current).toMatchObject({ day: { title: 'Test day' }, isLate: false });
    });

    it('the words do not change while someone reads or listens', async () => {
        const { result } = await open();
        await wait(4100);
        await show(DATE, true);
        await act(async () => ask('readings').resolve(READINGS));
        expect(result.current.day).toEqual(OURS);
        await show(DATE, false);
        expect(result.current).toMatchObject({ day: { title: 'Test day' }, isLate: false });
        await show(DATE, true);
        expect(result.current.day?.title).toBe('Test day');
    });

    it('when the server fails in the end, the same words stay', async () => {
        const { result } = await open();
        await wait(4100);
        const { day } = result.current;
        await act(async () => ask('readings').reject(new Error('x')));
        expect(result.current).toMatchObject({ isLate: false, savedAt: null });
        expect(result.current.day).toBe(day);
    });

    it('when the server fails and a text was missing, what is there now is shown, and nothing is late any more', async () => {
        server.ours = { ...OURS, readings: [...OURS.readings, { title: 'Psalm', citation: 'Test 2', text: '' }] };
        const { result } = await open();
        await wait(4100);
        server.ours = null;
        await show(DATE, true);
        await act(async () => ask('readings').reject(new Error('x')));
        expect(result.current).toMatchObject({ isLate: false, isLoading: false });
        expect(result.current.day?.readings).toHaveLength(2);
    });

    it('our Bible never takes the place of an official text', async () => {
        server.saved.set(`readings|${DATE}|en`, { value: READINGS, savedAt: 42 });
        const { result } = await open();
        await wait(4100);
        expect(result.current).toMatchObject({ day: { title: 'Test day' }, isLate: false });
        server.saved.clear();
        await act(async () => ask('readings').resolve({ ...READINGS, title: 'From the server' }));
        await act(async () => { server.saved.clear(); result.current.reload(); });
        await wait(4100);
        expect(result.current.day?.title).toBe('From the server');
    });

    it('another day: what was late for the old one does not come any more', async () => {
        const { result } = await open();
        await wait(3000);
        await show('2027-01-13');
        await wait(2000);
        expect(result.current).toMatchObject({ isLoading: true, day: null });
    });
});
