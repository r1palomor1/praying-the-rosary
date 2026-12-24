import { useCallback, useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { takeSnapshot } from '../data-safety/snapshots';
import { isInUse, useIsInUse, whenNobodyUsesIt } from './inUse';

const HOUR_MS = 60 * 60 * 1000;
/** Saving a copy or changing the version takes far less. After this, the app goes on without waiting. */
const TOO_LONG_MS = 5000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Looks for a new version when someone comes back to the app, at most once an hour. */
function checkOnReturn(registration: ServiceWorkerRegistration): void {
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < HOUR_MS) return;
        lastCheck = Date.now();
        registration.update().catch((error) => console.warn('Could not look for a new version:', error));
    });
}

/** Saves a copy of the data, then loads the new version. Does nothing, and resolves to false, while the app is in use. */
function updateNow(startNewVersion: () => Promise<void>): Promise<boolean> {
    return whenNobodyUsesIt(async () => {
        const copy = takeSnapshot('before-update').catch((error) => console.warn('No snapshot was saved before the update:', error));
        await Promise.race([copy, wait(TOO_LONG_MS)]);
        // Someone may have opened a prayer in the meantime.
        if (isInUse()) return false;
        await startNewVersion();
        // The page is loaded again as soon as the new version has taken over. In case it is not told:
        void wait(TOO_LONG_MS).then(() => { if (!isInUse()) window.location.reload(); });
        return true;
    });
}

/**
 * A new version is downloaded in the background. If nobody is using the app at
 * that moment, it starts at once. Otherwise it waits: `isUpdateReady` then tells
 * the first screen to offer it. It also starts by itself the next time the app
 * is opened after it was closed completely.
 */
export function useAppUpdate() {
    const [isWaiting, setIsWaiting] = useState(false);
    const isUsed = useIsInUse();
    const { needRefresh: [isDownloaded], updateServiceWorker } = useRegisterSW({
        onRegisteredSW: (_url, registration) => { if (registration) checkOnReturn(registration); },
        onRegisterError: (error) => console.warn('The app could not be prepared for use without a connection:', error),
    });

    const update = useCallback(() => updateNow(updateServiceWorker), [updateServiceWorker]);

    useEffect(() => {
        if (isDownloaded) update().then((isStarted) => setIsWaiting(!isStarted));
    }, [isDownloaded, update]);

    return { isUpdateReady: isWaiting && !isUsed, update };
}
