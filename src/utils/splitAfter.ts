/**
 * Splits a text after every place that `end` finds. Its first group stays with the part before; the rest is left out.
 * A regular expression could do this with a "lookbehind", but iPhones before iOS 16.4 cannot read one, and then the
 * whole app stays blank.
 */
export function splitAfter(text: string, end: RegExp): string[] {
    const parts: string[] = [];
    let from = 0;
    for (const found of text.matchAll(end)) {
        parts.push(text.slice(from, found.index + found[1].length));
        from = found.index + found[0].length;
    }
    return [...parts, text.slice(from)];
}
