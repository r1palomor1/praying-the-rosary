/**
 * Keeps the screen on while something is being said. Everyone who needs it holds
 * it, and the last one to let go lets the screen turn off again.
 */
import { useEffect } from 'react';

let holders = 0;
let isAllowed = true;
let lock: WakeLockSentinel | null = null;
let isAsking = false;

async function update(): Promise<void> {
    const isWanted = holders > 0 && isAllowed && document.visibilityState === 'visible';
    if (isWanted === (lock !== null && !lock.released) || isAsking || !('wakeLock' in navigator)) return;
    isAsking = true;
    try {
        if (isWanted) {
            lock = await navigator.wakeLock.request('screen');
        } else {
            const released = lock;
            lock = null;
            await released?.release();
        }
    } catch (error) {
        // A phone that saves power refuses it. The prayer goes on without it, and it is asked for at the next occasion.
        console.warn('The screen may turn off:', error);
        isAsking = false;
        return;
    }
    isAsking = false;
    // What was wanted may have changed in the meantime
    void update();
}

// The phone lets go of it whenever the app is hidden
document.addEventListener('visibilitychange', () => void update());

/** Returns how to let go. */
export function holdScreen(): () => void {
    let isHeld = true;
    holders++;
    void update();
    return () => {
        if (!isHeld) return;
        isHeld = false;
        holders--;
        void update();
    };
}

/** The setting "Keep screen on while praying". */
export function allowScreenOn(allow: boolean): void {
    isAllowed = allow;
    void update();
}

export function useScreenOn(isNeeded: boolean): void {
    useEffect(() => (isNeeded ? holdScreen() : undefined), [isNeeded]);
}

/** For the player of before (src/legacy). */
let letGo: (() => void) | null = null;
export const wakeLockManager = {
    async request(): Promise<boolean> {
        letGo ??= holdScreen();
        return 'wakeLock' in navigator;
    },
    async release(): Promise<void> {
        letGo?.();
        letGo = null;
    },
};
