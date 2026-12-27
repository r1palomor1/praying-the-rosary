import { useEffect, useRef } from 'react';

/** 1 is the next prayer, -1 the one before. */
export type Direction = 1 | -1;

interface Gestures {
    canGo: (direction: Direction) => boolean;
    onGo: (direction: Direction) => void;
    /** A tap beside the buttons. Undefined where it means nothing. */
    onTap?: () => void;
}

/** In pixels. A swipe that starts further out belongs to the phone, which goes back with it. */
const OUTER_EDGE = 24;
/** From here on it is known whether the finger swipes or scrolls. */
const DECIDED_AFTER = 10;
const FAR_ENOUGH = 72;
/** In pixels per millisecond. A quick flick may be shorter. */
const FAST_ENOUGH = 0.4;

const LEAVING = 130;
const ARRIVING = 220;

const NO_SWIPE = 'dialog, .prayer-header, .bottom-section';
const NO_TAP = `${NO_SWIPE}, .bead-string, button, a, label, input`;

const isIn = ({ target }: Event, places: string) => target instanceof Element && target.closest(places) !== null;
const at = (distance: number, width: number): Keyframe => ({ transform: `translateX(${distance}px)`, opacity: Math.max(0, 1 - Math.abs(distance) / (width * 0.8)) });

/**
 * A swipe to the left leads to the next prayer, one to the right to the one before, and the words follow the finger.
 * Scrolling stays with the browser: `touch-action: pan-y` on this area, and it takes the finger over when that moves up or down.
 */
export function usePrayerGestures(area: HTMLElement | null, gestures: Gestures): void {
    const latest = useRef(gestures);
    useEffect(() => { latest.current = gestures; });

    useEffect(() => {
        if (!area) return;
        let finger: { id: number; x: number; y: number; since: number; distance: number; isSwiping: boolean } | null = null;
        let isLeaving = false;
        let isHere = true;
        // The last ones lie on top: an announced mystery covers the prayer
        const words = () => [...area.querySelectorAll<HTMLElement>('.prayer-words')].at(-1);
        const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

        const moveWords = (distance: number) => {
            const element = words();
            if (element) Object.assign(element.style, distance && !isCalm() ? at(distance, area.clientWidth) : { transform: '', opacity: '' });
        };

        const letGo = () => {
            const from = finger?.isSwiping ? finger.distance : 0;
            finger = null;
            moveWords(0);
            if (from && !isCalm()) words()?.animate([at(from, area.clientWidth), at(0, 1)], { duration: ARRIVING, easing: 'ease-out' });
        };

        const goOn = (direction: Direction, from: number) => {
            // The prayer that was on the screen counts, also when the voice goes on in this moment
            const { onGo } = latest.current;
            const element = words();
            if (!element || isCalm()) {
                moveWords(0);
                onGo(direction);
                return;
            }
            isLeaving = true;
            const leaving = element.animate([at(from, area.clientWidth), { ...at(from - direction * 90, area.clientWidth), opacity: 0 }], { duration: LEAVING, easing: 'ease-in', fill: 'forwards' });
            leaving.onfinish = () => {
                isLeaving = false;
                if (!isHere) return;
                onGo(direction);
                moveWords(0);
                leaving.cancel();
                words()?.animate([{ ...at(direction * 48, area.clientWidth), opacity: 0 }, at(0, 1)], { duration: ARRIVING, easing: 'ease-out' });
            };
        };

        const onDown = (event: PointerEvent) => {
            // A second finger: they zoom
            if (!event.isPrimary) {
                letGo();
                return;
            }
            // With a mouse, words are selected this way
            if (event.pointerType === 'mouse' || isLeaving || isIn(event, NO_SWIPE)) return;
            if (event.clientX < OUTER_EDGE || event.clientX > window.innerWidth - OUTER_EDGE) return;
            finger = { id: event.pointerId, x: event.clientX, y: event.clientY, since: event.timeStamp, distance: 0, isSwiping: false };
        };

        const onMove = (event: PointerEvent) => {
            if (!finger || event.pointerId !== finger.id) return;
            const across = event.clientX - finger.x;
            const down = event.clientY - finger.y;
            if (!finger.isSwiping) {
                if (Math.hypot(across, down) < DECIDED_AFTER) return;
                // It scrolls, or words are being selected
                if (Math.abs(across) < Math.abs(down) * 1.2 || window.getSelection()?.isCollapsed === false) {
                    finger = null;
                    return;
                }
                finger.isSwiping = true;
                // The words may change while the finger is on them
                area.setPointerCapture(finger.id);
            }
            finger.distance = latest.current.canGo(across < 0 ? 1 : -1) ? across : across / 5;
            moveWords(finger.distance);
        };

        // Otherwise the browser may think that something is still rolling on, and the next tap would only stop that
        const keepFromBrowser = (event: TouchEvent) => { if (finger?.isSwiping && event.cancelable) event.preventDefault(); };

        const onUp = (event: PointerEvent) => {
            if (!finger || event.pointerId !== finger.id) return;
            const { distance, since, isSwiping } = finger;
            const direction = distance < 0 ? 1 : -1;
            const isFar = Math.abs(distance) > FAR_ENOUGH || (Math.abs(distance) > 30 && Math.abs(distance) / (event.timeStamp - since) > FAST_ENOUGH);
            if (!isSwiping || !isFar || !latest.current.canGo(direction)) {
                letGo();
                return;
            }
            finger = null;
            goOn(direction, distance);
        };

        const onClick = (event: MouseEvent) => {
            if (!isIn(event, NO_TAP) && window.getSelection()?.isCollapsed !== false) latest.current.onTap?.();
        };

        area.addEventListener('pointerdown', onDown);
        area.addEventListener('pointermove', onMove);
        area.addEventListener('touchmove', keepFromBrowser, { passive: false });
        area.addEventListener('pointerup', onUp);
        area.addEventListener('pointercancel', letGo);
        area.addEventListener('click', onClick);
        return () => {
            isHere = false;
            area.removeEventListener('pointerdown', onDown);
            area.removeEventListener('pointermove', onMove);
            area.removeEventListener('touchmove', keepFromBrowser);
            area.removeEventListener('pointerup', onUp);
            area.removeEventListener('pointercancel', letGo);
            area.removeEventListener('click', onClick);
        };
    }, [area]);
}
