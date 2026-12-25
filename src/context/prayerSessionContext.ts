import { createContext, useContext, useSyncExternalStore } from 'react';
import type { PrayerSession, SessionState } from '../engine/prayerSession';

export const PrayerSessionContext = createContext<PrayerSession | undefined>(undefined);

/** The one prayer session of the app. It goes on when the screen changes. */
export function usePrayerSession(): PrayerSession {
    const session = useContext(PrayerSessionContext);
    if (!session) throw new Error('usePrayerSession must be used within a PrayerSessionProvider');
    return session;
}

/** Where the session is. The component is shown again whenever that changes. */
export function useSessionState(): SessionState {
    const session = usePrayerSession();
    return useSyncExternalStore(session.subscribe, session.getState);
}
