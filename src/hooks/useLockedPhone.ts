import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { usePrayerSession } from '../context/prayerSessionContext';

/**
 * A recording goes on while the phone is locked or another app is open. The voice of the phone does not,
 * so with `pauses` it stops there, and goes on with the interrupted words when it is started again.
 */
export function useLockedPhone(pauses: boolean): void {
    const session = usePrayerSession();
    const { prayerVoice } = useApp();
    useEffect(() => {
        const onHidden = () => {
            if (!document.hidden || session.getState().isRecorded) return;
            // Between recordings only an intention is read by the phone. The Rosary goes on without it.
            if (prayerVoice === 'recorded' && session.skipIntentions()) return;
            if (pauses) session.pause();
        };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, [session, prayerVoice, pauses]);
}
