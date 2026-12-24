/**
 * Keeps the browser's history the same as what is on screen, so that Back works.
 *
 * The app knows its trail: the screens that were opened, and the windows open on
 * top of the last one. Each is one step of Back. `sync` compares that trail with
 * the browser's and adds, replaces or takes away steps until they agree. Moving
 * in the browser's history takes a moment, so everything goes through that one
 * function, one step at a time.
 *
 * It does not use React, so the error screen can use it when a screen has failed.
 */
import { addressOf, pathTo, screenInAddress, type AppScreen } from './screens';

const WINDOW = 'window';
/** A step the browser made itself, such as an address typed by hand. */
const UNKNOWN = 'unknown';
type Step = AppScreen | typeof WINDOW | typeof UNKNOWN;

export interface OpenWindow {
    close: () => void;
    /** While it is storing something, Back does not close it. */
    isBusy: () => boolean;
}

export interface NavigationRules {
    /** The screen to show when `asked` is reached by an address, a reload, Back or Forward. */
    screenToOpen: (asked: AppScreen) => AppScreen;
    /** Back or Forward leaves `screen`: do what its own Home button does, apart from going there. */
    onLeave: (screen: AppScreen) => void;
}

let screens: AppScreen[] = [];
let windows: OpenWindow[] = [];
let rules: NavigationRules = { screenToOpen: (asked) => asked, onLeave: () => {} };
let showScreen: (screen: AppScreen) => void = () => {};
/** What the open screen does before Back leaves it, such as stopping its audio. */
const leaveActions = new Set<() => void>();

const currentScreen = () => screens[screens.length - 1];
const isScreen = (step: Step): step is AppScreen => step !== WINDOW && step !== UNKNOWN;
const sameSteps = (a: readonly Step[], b: readonly Step[]) => a.length === b.length && a.every((step, index) => step === b[index]);

// ─── The browser's side ────────────────────────────────────────────────────

/** Where the browser is, or `null` for a step this app did not make. */
function browserTrail(): Step[] | null {
    const trail = (window.history.state as { trail?: Step[] } | null)?.trail;
    return Array.isArray(trail) && trail.length > 0 ? trail : null;
}

function writeStep(how: 'pushState' | 'replaceState', trail: Step[]): void {
    const screen = [...trail].reverse().find(isScreen);
    // Only the part after # changes, so ?debug=1 stays.
    window.history[how]({ trail }, '', screen && addressOf(screen));
}

let arrived: (() => void) | null = null;

/** Moves back in the browser's history. Resolves to false if the browser did not move. */
function goBack(steps: number): Promise<boolean> {
    return new Promise((resolve) => {
        const finish = (moved: boolean) => {
            clearTimeout(tooLong);
            arrived = null;
            resolve(moved);
        };
        const tooLong = setTimeout(() => finish(false), 2000);
        arrived = () => finish(true);
        window.history.go(-steps);
    });
}

let isSyncing = false;

async function sync(): Promise<void> {
    if (isSyncing) return;
    isSyncing = true;
    try {
        // Far more rounds than are ever needed; a browser that behaves unexpectedly must not keep the app busy.
        for (let round = 0; round < 50; round++) {
            const wanted: Step[] = [...screens, ...windows.map(() => WINDOW as Step)];
            const actual = browserTrail() ?? [UNKNOWN];
            if (wanted.length === 0 || sameSteps(wanted, actual)) return;

            let common = 0;
            while (common < actual.length && actual[common] === wanted[common]) common++;

            if (common === actual.length) {
                writeStep('pushState', wanted.slice(0, common + 1));
                continue;
            }
            const keep = Math.max(1, Math.min(wanted.length, common + 1));
            if (actual.length === keep) writeStep('replaceState', wanted.slice(0, keep));
            else if (!(await goBack(actual.length - keep))) return;
        }
    } catch (error) {
        // Back may then do less, but the app goes on.
        console.warn('The browser history could not be updated:', error);
    } finally {
        isSyncing = false;
    }
}

let isScheduled = false;

/** Waits until everything that happens now is done: a window that is replaced by another needs no step at all. */
function scheduleSync(): void {
    if (isScheduled) return;
    isScheduled = true;
    queueMicrotask(() => {
        isScheduled = false;
        void sync();
    });
}

// ─── The person presses Back or Forward ────────────────────────────────────

function openByHistory(trail: AppScreen[]): void {
    for (const leave of [...leaveActions]) leave();
    rules.onLeave(currentScreen());

    const asked = trail[trail.length - 1];
    const allowed = rules.screenToOpen(asked);
    if (allowed === asked) screens = trail;
    else screens = trail[trail.length - 2] === allowed ? trail.slice(0, -1) : [...trail.slice(0, -1), allowed];
    windows = [];
    showScreen(currentScreen());
}

function handlePopState(): void {
    if (arrived) {
        arrived();
        return;
    }

    const trail = browserTrail();
    if (!trail) {
        // An address typed by hand, or a link: one step after the ones we know.
        const typed = screenInAddress(window.location.hash);
        window.history.replaceState({ trail: [...screens, ...windows.map(() => WINDOW), UNKNOWN] }, '');
        if (typed && typed !== currentScreen() && !windows.some((open) => open.isBusy())) openByHistory([...screens, typed]);
    } else {
        const wantedScreens = trail.filter(isScreen);
        if (sameSteps(wantedScreens, screens)) {
            // Back closes the window on top. Forward does not open one again.
            while (windows.length > trail.length - wantedScreens.length && !windows[windows.length - 1].isBusy()) windows.pop()?.close();
        } else if (wantedScreens.length > 0 && !windows.some((open) => open.isBusy())) {
            openByHistory(wantedScreens);
        }
    }
    scheduleSync();
}

// ─── What the app uses ─────────────────────────────────────────────────────

/** Decides the first screen, once. Called again, for example after an error, it gives the screen that was open. */
export function startNavigation(firstRules: NavigationRules, needsLanguage: boolean): AppScreen {
    rules = firstRules;
    if (screens.length > 0) return currentScreen();
    if (needsLanguage) screens = ['language'];
    else {
        const asked = screenInAddress(window.location.hash);
        const before = browserTrail()?.filter(isScreen) ?? [];
        // After a reload the way back is still known.
        const trail = asked && before[before.length - 1] === asked ? before : pathTo(asked ?? 'prayer-selection');
        const allowed = rules.screenToOpen(trail[trail.length - 1]);
        const known = trail.indexOf(allowed);
        screens = known >= 0 ? trail.slice(0, known + 1) : pathTo(allowed);
    }
    return currentScreen();
}

export function setNavigationRules(newRules: NavigationRules): void {
    rules = newRules;
}

/** Follows the browser, and calls `show` when another screen must be shown. Returns how to stop. */
export function connectNavigation(show: (screen: AppScreen) => void): () => void {
    showScreen = show;
    // Coming back to a screen, the browser would otherwise jump to where it was scrolled before.
    window.history.scrollRestoration = 'manual';
    window.addEventListener('popstate', handlePopState);
    scheduleSync();
    return () => window.removeEventListener('popstate', handlePopState);
}

function show(trail: AppScreen[]): void {
    screens = trail;
    windows = [];
    showScreen(currentScreen());
    scheduleSync();
}

/** Opens a screen. Back returns to the present one. */
export function navigate(screen: AppScreen): void {
    if (screen !== currentScreen()) show([...screens, screen]);
}

/** Returns to a screen that was open before. If it was not, it takes the place of the present one. */
export function goBackTo(screen: AppScreen): void {
    const index = screens.lastIndexOf(screen);
    show(index >= 0 ? screens.slice(0, index + 1) : [...screens.slice(0, Math.max(1, screens.length - 1)), screen]);
}

/** Opens a completion screen. Back goes to `home`, never into the prayer that was finished. */
export function finishAt(completion: AppScreen, home: AppScreen): void {
    const index = screens.lastIndexOf(home);
    show([...(index >= 0 ? screens.slice(0, index + 1) : [screens[0], home]), completion]);
}

/** Leaves the language choice for good. */
export function startAt(screen: AppScreen): void {
    show([screen]);
}

/** Adds a window on top of the screen: Back closes it. Returns what to call when it is closed another way. */
export function openWindow(opened: OpenWindow): () => void {
    windows.push(opened);
    scheduleSync();
    return () => {
        const index = windows.indexOf(opened);
        if (index < 0) return;
        windows.splice(index, 1);
        scheduleSync();
    };
}

/** `leave` runs when Back or Forward leaves the open screen. Returns how to take it away. */
export function beforeLeaving(leave: () => void): () => void {
    leaveActions.add(leave);
    return () => leaveActions.delete(leave);
}

/** Loads the app again at one of its screens. For when the app itself has failed and cannot change screens. */
export function reloadAt(screen: AppScreen): void {
    window.history.replaceState(null, '', addressOf(screen));
    window.location.reload();
}
