import { useEffect } from 'react';
import { forgetReload } from '../components/ErrorBoundary';

/** On a prayer screen, the title of the prayer that is open. Anywhere else, the main heading. */
const HEADINGS = ['.app-container .prayer-title', '.app-container h1'];

/** For people who use a screen reader or a keyboard: they start at the top of the new screen. */
function focusHeading(): void {
    // Something in the new screen already took the focus.
    if (document.activeElement && document.activeElement !== document.body) return;
    const heading = HEADINGS.map((selector) => document.querySelector<HTMLElement>(selector)).find(Boolean);
    if (!heading) return;
    heading.tabIndex = -1;
    heading.style.outline = 'none';
    heading.focus({ preventScroll: true });
}

/** Placed after a screen, so it appears at the moment that screen is really there. */
export function ScreenReady({ moveFocus }: { moveFocus: boolean }) {
    useEffect(() => {
        forgetReload();
        if (moveFocus) focusHeading();
    }, [moveFocus]);
    return null;
}
