import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const REST_AFTER = 6000;

/**
 * Whether this part of the screen may step back, because nobody has touched anything for a while.
 * It never does while someone goes through it with the keyboard. `wake` brings it back.
 */
export function useResting(mayRest: boolean, element: RefObject<HTMLElement | null>): { isResting: boolean; wake: () => void } {
    const [isResting, setIsResting] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const mayRestNow = useRef(mayRest);

    const wake = useCallback(() => {
        setIsResting(false);
        clearTimeout(timer.current);
        if (!mayRestNow.current) return;
        timer.current = setTimeout(function rest() {
            if (element.current?.querySelector(':focus-visible')) timer.current = setTimeout(rest, REST_AFTER);
            else setIsResting(true);
        }, REST_AFTER);
    }, [element]);

    useEffect(() => {
        mayRestNow.current = mayRest;
        wake();
        return () => clearTimeout(timer.current);
    }, [mayRest, wake]);

    useEffect(() => {
        let place = '';
        const wakeWhenMoved = ({ screenX, screenY }: PointerEvent) => {
            // Some browsers also send this when the page moves under a mouse that lies still
            if (place === (place = `${screenX}/${screenY}`)) return;
            wake();
        };
        const events = ['pointerdown', 'keydown', 'wheel', 'focusin'] as const;
        for (const event of events) window.addEventListener(event, wake, { passive: true });
        window.addEventListener('pointermove', wakeWhenMoved, { passive: true });
        return () => {
            for (const event of events) window.removeEventListener(event, wake);
            window.removeEventListener('pointermove', wakeWhenMoved);
        };
    }, [wake]);

    return { isResting: isResting && mayRest, wake };
}
