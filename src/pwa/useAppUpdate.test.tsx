import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeSnapshot } from '../data-safety/snapshots';
import { useInUse } from './inUse';
import { useAppUpdate } from './useAppUpdate';

const { worker } = vi.hoisted(() => ({
    worker: { isDownloaded: false, start: vi.fn(async () => {}), options: {} as { onRegisteredSW?: (url: string, registration: unknown) => void } },
}));
vi.mock('virtual:pwa-register/react', () => ({
    useRegisterSW: (options: typeof worker.options) => {
        worker.options = options;
        return { needRefresh: [worker.isDownloaded], updateServiceWorker: worker.start };
    },
}));
vi.mock('../data-safety/snapshots', () => ({ takeSnapshot: vi.fn(async () => 1) }));

let root: Root;
let app: ReturnType<typeof useAppUpdate>;
function App({ isPraying, onRender }: { isPraying: boolean; onRender: (update: typeof app) => void }) {
    useInUse(isPraying);
    onRender(useAppUpdate());
    return null;
}
const show = (isPraying: boolean) => act(async () => root.render(<App isPraying={isPraying} onRender={(update) => { app = update; }} />));

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    vi.clearAllMocks();
    worker.isDownloaded = false;
    root = createRoot(document.createElement('div'));
});
afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
});

describe('a new version', () => {
    it('starts at once when nobody is using the app, after saving a copy', async () => {
        await show(false);
        worker.isDownloaded = true;
        await show(false);
        expect(takeSnapshot).toHaveBeenCalledWith('before-update');
        expect(worker.start).toHaveBeenCalledTimes(1);
        expect(vi.mocked(takeSnapshot).mock.invocationCallOrder[0]).toBeLessThan(worker.start.mock.invocationCallOrder[0]);
        expect(app.isUpdateReady).toBe(false);
    });

    it('waits during a prayer, and is only offered afterwards', async () => {
        await show(true);
        worker.isDownloaded = true;
        await show(true);
        expect(worker.start).not.toHaveBeenCalled();
        expect(app.isUpdateReady, 'nothing is offered during the prayer').toBe(false);
        await show(false);
        expect(app.isUpdateReady).toBe(true);
        expect(worker.start, 'it does not start by itself any more').not.toHaveBeenCalled();
        await act(async () => { expect(await app.update()).toBe(true); });
        expect(worker.start).toHaveBeenCalledTimes(1);
    });

    it('does not start when a prayer was opened while the copy was being saved', async () => {
        let saved: (id: number) => void = () => {};
        vi.mocked(takeSnapshot).mockReturnValueOnce(new Promise((resolve) => { saved = resolve; }));
        worker.isDownloaded = true;
        await show(false);
        await show(true);
        await act(async () => saved(1));
        expect(worker.start).not.toHaveBeenCalled();
        await show(false);
        expect(app.isUpdateReady).toBe(true);
    });

    it.each([
        ['fails', () => Promise.reject(new Error('no storage'))],
        ['never ends', () => new Promise<number>(() => {})],
    ])('starts all the same when saving the copy %s', async (_, save) => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.mocked(takeSnapshot).mockImplementationOnce(save);
        worker.isDownloaded = true;
        await show(false);
        await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
        expect(worker.start).toHaveBeenCalledTimes(1);
    });
});

it('coming back to the app looks for a new version at most once an hour, also without a connection', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await show(false);
    const update = vi.fn(() => Promise.reject(new Error('offline')));
    worker.options.onRegisteredSW?.('/sw.js', { update });
    const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
    comeBack();
    expect(update).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    comeBack();
    comeBack();
    expect(update).toHaveBeenCalledTimes(1);
});
