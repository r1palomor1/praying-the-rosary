const wantsLessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const scrolls = (element: Element) => element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);

/**
 * Brings what is being said to the middle. For someone who has asked their device for
 * less motion nothing moves, unless they could not see it at all: then it is simply there.
 */
export function showInTheMiddle(element: Element | null | undefined): void {
    if (!element) return;
    // Only what the person could scroll too. Moving anything else would shift the whole screen.
    let area = element.parentElement;
    while (area && area !== document.body && !scrolls(area)) area = area.parentElement;
    if (!area) return;
    const isPage = area === document.body;
    if (isPage && getComputedStyle(document.body).overflowY === 'hidden') return;
    const box = element.getBoundingClientRect();
    const view = isPage ? { top: 0, height: window.innerHeight } : area.getBoundingClientRect();
    const by = box.top + box.height / 2 - (view.top + view.height / 2);
    const still = wantsLessMotion();
    if (still && box.top >= view.top && box.bottom <= view.top + view.height) return;
    (isPage ? window : area).scrollBy({ top: by, behavior: still ? 'instant' : 'smooth' });
}

/** Shows the end of a list, such as the newest message. Only the list moves, never the window or the page around it. */
export function scrollToEnd(list: Element | null | undefined): void {
    if (!list || list.scrollHeight <= list.clientHeight) return;
    list.scrollTo({ top: list.scrollHeight, behavior: wantsLessMotion() ? 'instant' : 'smooth' });
}
