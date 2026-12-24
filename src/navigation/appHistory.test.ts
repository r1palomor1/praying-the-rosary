import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppScreen } from './screens';

type History = typeof import('./appHistory');
let app: History;
let shown: AppScreen[];
let left: AppScreen[];
let disconnect: () => void;
let allowed: (asked: AppScreen) => AppScreen;

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
const back = async () => { window.history.back(); await settle(); };
const steps = () => (window.history.state as { trail: string[] } | null)?.trail;

async function start(hash = '', needsLanguage = false) {
    vi.resetModules();
    window.history.pushState(null, '', `/${hash}`);
    app = await import('./appHistory');
    shown = [];
    left = [];
    allowed = (asked) => asked;
    const first = app.startNavigation({ screenToOpen: (asked) => allowed(asked), onLeave: (screen) => left.push(screen) }, needsLanguage);
    disconnect = app.connectNavigation((screen) => shown.push(screen));
    await settle();
    return first;
}

const openWindow = (isBusy = () => false) => {
    const close = vi.fn();
    return { close, closed: app.openWindow({ close, isBusy }) };
};

beforeEach(async () => { await start(); });
afterEach(() => disconnect());

describe('the browser history follows the app', () => {
    it('Back returns through the screens that were opened, and tells which one was left', async () => {
        app.navigate('home');
        app.navigate('prayer');
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'home', 'prayer']);
        expect(window.location.hash).toBe('#/prayer');
        await back();
        await back();
        expect(shown.slice(-2)).toEqual(['home', 'prayer-selection']);
        expect(left).toEqual(['prayer', 'home']);
        expect(window.location.hash).toBe('#/prayer-selection');
    });

    it('a completion takes the place of the prayer', async () => {
        app.navigate('home');
        app.navigate('prayer');
        await settle();
        app.finishAt('complete', 'home');
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'home', 'complete']);
        await back();
        expect(shown.at(-1)).toBe('home');
    });

    it('a completion opened without the Rosary home still goes back to it', async () => {
        app.navigate('prayer');
        app.finishAt('complete', 'home');
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'home', 'complete']);
    });

    it('a screen that may no longer be opened is skipped by Forward', async () => {
        app.navigate('home');
        app.navigate('prayer');
        await settle();
        await back();
        allowed = (asked) => (asked === 'prayer' ? 'home' : asked);
        window.history.forward();
        await settle();
        expect(shown.at(-1)).toBe('home');
        expect(steps()).toEqual(['prayer-selection', 'home']);
    });

    it('the language choice is not in the way back', async () => {
        disconnect();
        expect(await start('#/progress', true)).toBe('language');
        app.startAt('prayer-selection');
        await settle();
        expect(steps()).toEqual(['prayer-selection']);
    });
});

describe('windows', () => {
    it('Back closes only the one on top', async () => {
        app.navigate('home');
        const settings = openWindow();
        const textSize = openWindow();
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'home', 'window', 'window']);
        await back();
        expect(textSize.close).toHaveBeenCalledTimes(1);
        expect(settings.close).not.toHaveBeenCalled();
        textSize.closed(); // The component goes away and reports it too.
        await settle();
        await back();
        expect(settings.close).toHaveBeenCalledTimes(1);
        expect(left).toEqual([]);
        expect(steps()).toEqual(['prayer-selection', 'home']);
    });

    it('a window closed by its own button, or one that takes its place, leaves nothing behind', async () => {
        const first = openWindow();
        await settle();
        first.closed();
        const second = openWindow(); // At the same moment
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'window']);
        second.closed();
        await settle();
        expect(steps()).toEqual(['prayer-selection']);
    });

    it('opened, closed and opened at once, as StrictMode does, is one step', async () => {
        openWindow().closed();
        openWindow();
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'window']);
    });

    it('stays while something is being stored, however often Back is pressed', async () => {
        app.navigate('home');
        openWindow();
        let busy = true;
        const importing = openWindow(() => busy);
        await settle();
        await back();
        await back();
        window.history.go(-3);
        await settle();
        expect(importing.close).not.toHaveBeenCalled();
        expect(left).toEqual([]);
        expect(steps()).toEqual(['prayer-selection', 'home', 'window', 'window']);
        busy = false;
        await back();
        expect(importing.close).toHaveBeenCalledTimes(1);
    });

    it('opening another screen closes them all', async () => {
        openWindow();
        openWindow();
        await settle();
        app.navigate('progress');
        await settle();
        expect(steps()).toEqual(['prayer-selection', 'progress']);
    });
});

it('what a screen does before it is left runs on Back, and not after it is gone', async () => {
    const stop = vi.fn();
    app.navigate('prayer');
    const forget = app.beforeLeaving(stop);
    await settle();
    await back();
    expect(stop).toHaveBeenCalledTimes(1);
    forget();
    app.navigate('prayer');
    await settle();
    await back();
    expect(stop).toHaveBeenCalledTimes(1);
});
