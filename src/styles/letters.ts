const LETTERS = [
    '400 1em Cinzel', '600 1em Cinzel', '700 1em Cinzel',
    '400 1em "Crimson Text"', 'italic 400 1em "Crimson Text"', '600 1em "Crimson Text"',
    '400 1em Manrope', '500 1em Manrope', '600 1em Manrope',
];

/**
 * Loads all typefaces once the first screen is up. The browser would load each one only when it is first needed,
 * and the text of a window that is just opening would jump when it arrives.
 */
export function loadLetters(): void {
    const load = () => { for (const letters of LETTERS) document.fonts?.load(letters).catch(() => { /* Another typeface is shown */ }); };
    const whenIdle = () => { if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 3000 }); else setTimeout(load, 1000); };
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
}
