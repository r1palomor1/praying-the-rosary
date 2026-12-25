import { beforeEach, expect, it, vi } from 'vitest';

let wakeLock: typeof import('./wakeLock');
let locks: { released: boolean; release: () => Promise<void> }[];
const request = vi.fn(() => {
    const lock = { released: false, release: () => Promise.resolve(void (lock.released = true)) };
    locks.push(lock);
    return Promise.resolve(lock);
});
const on = () => locks.filter(({ released }) => !released).length;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(async () => {
    vi.resetModules();
    locks = [];
    request.mockClear();
    vi.stubGlobal('navigator', { wakeLock: { request } });
    wakeLock = await import('./wakeLock');
});

it('the screen stays on until the last one lets go', async () => {
    const rosary = wakeLock.holdScreen();
    const bible = wakeLock.holdScreen();
    await settle();
    expect(on()).toBe(1);
    rosary();
    rosary();
    await settle();
    expect(on()).toBe(1);
    bible();
    await settle();
    expect(on()).toBe(0);
});

it('let go before the phone has answered, it does not stay on', async () => {
    wakeLock.holdScreen()();
    await settle();
    expect(on()).toBe(0);
});

it('the phone let go of it while the app was hidden: it is asked for again', async () => {
    wakeLock.holdScreen();
    await settle();
    locks[0].released = true;
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(on()).toBe(0);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(on()).toBe(1);
    visibility.mockRestore();
});

it('with the setting off, the screen may turn off, also in the middle of a prayer', async () => {
    const letGo = wakeLock.holdScreen();
    await settle();
    wakeLock.allowScreenOn(false);
    await settle();
    expect(on()).toBe(0);
    wakeLock.allowScreenOn(true);
    await settle();
    expect(on()).toBe(1);
    letGo();
    await settle();
    expect(on()).toBe(0);
});

it('a phone that refuses is not asked again and again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    request.mockImplementationOnce(() => Promise.reject(new Error('battery')));
    wakeLock.holdScreen();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
});
