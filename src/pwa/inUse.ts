/**
 * Whether the app is being used in a way that loading it again would interrupt:
 * a prayer or another screen is open, a window is open, or something is playing.
 *
 * All open windows and tabs of the app share one browser lock, so that an update
 * started in one of them never reloads another one in the middle of a prayer.
 */
import { useEffect, useSyncExternalStore } from 'react';

const LOCK = 'rosary-in-use';

let uses = 0;
let releaseLock: (() => void) | null = null;
const listeners = new Set<() => void>();

function holdLock(): () => void {
    let release = () => {};
    const released = new Promise<void>((resolve) => { release = resolve; });
    navigator.locks?.request(LOCK, { mode: 'shared' }, () => released).catch((error) => console.warn('Other windows cannot be told:', error));
    return release;
}

function change(by: 1 | -1): void {
    uses += by;
    if (uses > 0) releaseLock ??= holdLock();
    else {
        releaseLock?.();
        releaseLock = null;
    }
    for (const listener of listeners) listener();
}

export const isInUse = () => uses > 0;

/** Says that the app is in use for as long as `inUse` is true. */
export function useInUse(inUse: boolean): void {
    useEffect(() => {
        if (!inUse) return;
        change(1);
        return () => change(-1);
    }, [inUse]);
}

export function useIsInUse(): boolean {
    return useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, isInUse);
}

/** Runs `action` only when no window of the app is in use. Resolves to false if one is. */
export async function whenNobodyUsesIt(action: () => Promise<boolean>): Promise<boolean> {
    if (isInUse()) return false;
    if (!navigator.locks) return action();
    return navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => (lock ? action() : false));
}
