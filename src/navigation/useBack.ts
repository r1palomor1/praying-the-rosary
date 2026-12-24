import { useEffect, useRef } from 'react';
import { useInUse } from '../pwa/inUse';
import { beforeLeaving, openWindow } from './appHistory';

/**
 * While `isOpen`, the Back button closes this window instead of leaving the screen.
 * Not while `isBusy`: something is being stored then.
 */
export function useBackToClose(isOpen: boolean, onClose: () => void, isBusy = false): void {
    useInUse(isOpen);
    const latest = useRef({ onClose, isBusy });
    useEffect(() => { latest.current = { onClose, isBusy }; });

    useEffect(() => {
        if (!isOpen) return;
        return openWindow({ close: () => latest.current.onClose(), isBusy: () => latest.current.isBusy });
    }, [isOpen]);
}

/** Runs `leave` when the Back button leaves this screen, as the screen's own button does. */
export function useBeforeLeaving(leave: () => void): void {
    const latest = useRef(leave);
    useEffect(() => { latest.current = leave; });
    useEffect(() => beforeLeaving(() => latest.current()), []);
}
