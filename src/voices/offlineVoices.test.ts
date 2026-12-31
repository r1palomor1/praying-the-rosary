import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { installFakeSound } from '../test/fakeSound';

let sound: ReturnType<typeof installFakeSound>;
let voices: typeof import('./offlineVoices').offlineVoices;
let isOnDevice: typeof import('./voiceMaker').isOnDevice;

beforeEach(async () => {
    vi.resetModules();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sound = installFakeSound();
    const { fetch } = globalThis;
    vi.stubGlobal('fetch', (url: string, options?: RequestInit) => (url.endsWith('list.json') && sound.state.answer(url) === 'ok' ? Promise.resolve(new Response(readFileSync(`public${url}`, 'utf8'))) : fetch(url, options)));
    voices = (await import('./offlineVoices')).offlineVoices;
    ({ isOnDevice } = await import('./voiceMaker'));
    return () => vi.restoreAllMocks();
});
const keptOf = (voice: string) => [...sound.kept.keys()].filter((url) => url.startsWith(`/voices/v1/${voice}/`)).length;

it('tells how many bytes are there, not how many files', async () => {
    await voices.look('kristin');
    const { bytes, total } = voices.stateOf('kristin');
    expect(voices.stateOf('kristin')).toMatchObject({ status: 'incomplete', kept: 0 });
    expect(total).toBe(bytes);
    expect(bytes).toBeGreaterThan(45_000_000);
    expect(bytes).toBeLessThan(55_000_000);
    await voices.download('kristin');
    expect(voices.stateOf('kristin')).toMatchObject({ status: 'complete', kept: bytes });
    expect(await isOnDevice('kristin')).toBe(true);
    expect(await isOnDevice('john')).toBe(false);
});

it('what two voices share is loaded once, and stays while one of them needs it', async () => {
    await voices.download('kristin');
    await voices.look('john');
    const { total, kept } = voices.stateOf('john');
    expect(total - kept).toBeLessThan(34_000_000);
    await voices.download('john');

    await voices.remove('kristin');
    expect(keptOf('kristin')).toBe(0);
    expect(await isOnDevice('john')).toBe(true);
    await voices.remove('john');
    expect([...sound.kept.keys()]).toEqual(['/voices/v1/list.json']);
});

it('without internet nothing is promised', async () => {
    sound.state.answer = () => 'offline';
    await voices.look('claude');
    expect(voices.stateOf('claude').status).toBe('unavailable');
    expect(await isOnDevice('claude')).toBe(false);
});
