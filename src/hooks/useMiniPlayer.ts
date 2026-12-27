import { useState } from 'react';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import type { MysterySetType } from '../types';

/**
 * Whether the small player bar is there: from the moment the voice prays on one of its screens until it is
 * closed there or that screen is left. Paused, it stays, so that the prayer can go on from the bar.
 */
export function useMiniPlayer(isHere: boolean, mysterySet: MysterySetType) {
    const session = usePrayerSession();
    const { prayerId, status, stepIndex } = useSessionState();
    const [isOpen, setIsOpen] = useState(false);
    const isPlaying = status === 'playing';
    if (isHere && isPlaying && !isOpen) setIsOpen(true);
    if (!isHere && isOpen) setIsOpen(false);

    // Not after the last prayer, and not when what was prayed has been cleared
    const isUnderWay = isPlaying || status === 'paused' || (status === 'idle' && stepIndex > 0);
    return {
        isShown: isHere && isOpen && isUnderWay && prayerId === mysterySet,
        close: () => {
            session.pause();
            setIsOpen(false);
        },
    };
}
