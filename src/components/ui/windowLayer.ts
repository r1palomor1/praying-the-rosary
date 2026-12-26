/**
 * The windows that are open, the last one in front.
 *
 * The browser puts a <dialog> in front of the whole page and keeps the focus inside it. This adds the rest:
 * the page behind stands still, the focus returns to where it was, and short messages know which window is
 * in front. Safari before 15.4 has no real <dialog>; there the window only lies on top of the page.
 */
import { useSyncExternalStore } from 'react';

interface OpenedWindow {
    element: HTMLDialogElement;
    /** Had the focus before, such as the button that opened the window. */
    opener: Element | null;
    /** The window it was opened from. */
    below: OpenedWindow | undefined;
}

const windows: OpenedWindow[] = [];
const listeners = new Set<() => void>();
const front = (): HTMLElement | null => windows[windows.length - 1]?.element ?? null;

export const canBeModal = typeof HTMLDialogElement !== 'undefined' && 'showModal' in HTMLDialogElement.prototype;

function changed(): void {
    const { style, clientWidth } = document.documentElement;
    if (windows.length === 0) {
        style.overflow = '';
        style.scrollbarGutter = '';
    } else if (style.overflow !== 'hidden') {
        // Where a scrollbar takes up room, that room stays, so that the page does not jump
        if (window.innerWidth > clientWidth) style.scrollbarGutter = 'stable';
        style.overflow = 'hidden';
    }
    for (const listener of listeners) listener();
}

/** Usually the browser does this. It cannot when two windows close together, or when the opener is gone. */
function returnFocus(closed: OpenedWindow): void {
    if (document.activeElement && document.activeElement !== document.body) return;
    for (let from: OpenedWindow | undefined = closed; from; from = from.below) {
        if (from.opener instanceof HTMLElement && from.opener.isConnected) {
            from.opener.focus({ preventScroll: true });
            return;
        }
    }
}

/** Shows the window in front of everything. Returns how to close it. */
export function showInFront(element: HTMLDialogElement): () => void {
    const opened: OpenedWindow = { element, opener: document.activeElement, below: windows[windows.length - 1] };
    if (canBeModal) element.showModal();
    else element.setAttribute('open', '');
    windows.push(opened);
    changed();
    return () => {
        windows.splice(windows.indexOf(opened), 1);
        if (canBeModal) element.close();
        else element.removeAttribute('open');
        changed();
        queueMicrotask(() => returnFocus(opened));
    };
}

/**
 * The window in front, or null. What must be seen and pressed while a window is open has to be drawn inside it:
 * the browser makes everything outside it unreachable.
 */
export function useFrontWindow(): HTMLElement | null {
    return useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, front);
}
