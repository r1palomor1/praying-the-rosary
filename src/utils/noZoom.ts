/**
 * Two fingers do not change the size of the app. The page says so too (index.html, `touch-action` in index.css), but a browser
 * may ignore that: the one of Samsung does, unless a person changes it in its settings. Text Size in Settings makes the words larger.
 */
export function keepSize(): void {
    // Only the beginning of a touch is needed for it. One finger is left to the browser, so scrolling stays as it is.
    window.addEventListener('touchstart', (event) => { if (event.touches.length > 1 && event.cancelable) event.preventDefault(); }, { passive: false, capture: true });

    // If it happened all the same, a page that asks for another size at first is shown in that size again
    const page = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    window.visualViewport?.addEventListener('resize', () => {
        if (!page || window.visualViewport!.scale < 1.01) return;
        page.content = page.content.replace(/initial-scale=[\d.]+/, (now) => (now === 'initial-scale=1.0' ? 'initial-scale=1.0001' : 'initial-scale=1.0'));
    });
}
