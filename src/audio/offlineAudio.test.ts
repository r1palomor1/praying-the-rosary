import { beforeEach, expect, it, vi } from 'vitest';
import { installFakeSound } from '../test/fakeSound';
import { allClips } from './clips';

let sound: ReturnType<typeof installFakeSound>;
let offline: typeof import('./offlineAudio');
const TOTAL = allClips('en').length;

beforeEach(async () => {
    vi.resetModules();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sound = installFakeSound();
    offline = await import('./offlineAudio');
    return () => vi.restoreAllMocks();
});

const english = () => offline.offlineStateOf('en');

it('downloads every recording of one language, tells how far it is, and removes them again', async () => {
    await offline.lookAtOfflineAudio('en');
    expect(english()).toMatchObject({ status: 'incomplete', kept: 0, total: TOTAL });
    expect(english().bytes).toBeGreaterThan(5_000_000);

    sound.state.takes = 5;
    const download = offline.downloadOfflineAudio('en');
    await vi.waitFor(() => expect(english().kept).toBeGreaterThan(10), { interval: 1 });
    expect(english().status).toBe('downloading');
    await download;
    expect(english()).toMatchObject({ status: 'complete', kept: TOTAL });
    expect(sound.kept.size).toBe(TOTAL);
    expect([...sound.kept.keys()].every((url) => url.startsWith('/audio/v1/en/'))).toBe(true);

    await offline.removeOfflineAudio('en');
    expect(sound.kept.size).toBe(0);
    expect(english().status).toBe('incomplete');
});

it('when it is stopped or the internet fails, what is there stays, and the next time only the rest is fetched', async () => {
    let answers = 0;
    sound.state.answer = (url) => (url.endsWith('.m4a') && ++answers > 100 ? 'offline' : 'ok');
    await offline.downloadOfflineAudio('en');
    expect(english()).toMatchObject({ status: 'failed', kept: 100 });

    sound.state.answer = () => 'ok';
    sound.state.takes = 5;
    const { length } = sound.asked;
    const download = offline.downloadOfflineAudio('en');
    await vi.waitFor(() => expect(sound.kept.size).toBeGreaterThan(120), { interval: 1 });
    offline.stopOfflineDownload('en');
    await download;
    const { kept, status } = english();
    expect(status).toBe('incomplete');
    expect(kept).toBeGreaterThan(120);
    await offline.downloadOfflineAudio('en');
    expect(english().status).toBe('complete');
    expect(sound.asked.length - length, 'at most the ones that were on their way are fetched twice').toBeLessThanOrEqual(TOTAL - 100 + 6);
});

it('without internet and without a list, nothing is promised', async () => {
    sound.state.answer = () => 'offline';
    await offline.lookAtOfflineAudio('en');
    expect(english().status).toBe('unavailable');
});
