/** The name of the card of a part on the page. */
export const cardId = (id: string) => `readings-part-${id}`;

/** Glides to the card of a part, unless all of it is seen already. The room for the audio bar is in ReadingPart.css. */
export function showCardOf(id: string): void {
    // The button that was tapped may go away, and the page is then a little shorter
    requestAnimationFrame(() => {
        const card = document.getElementById(cardId(id));
        if (!card) return;
        const { top, bottom } = card.getBoundingClientRect();
        if (top >= 0 && bottom + parseFloat(getComputedStyle(card).scrollMarginBottom) <= window.innerHeight) return;
        const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        card.scrollIntoView({ block: 'center', behavior: isCalm ? 'auto' : 'smooth' });
    });
}
