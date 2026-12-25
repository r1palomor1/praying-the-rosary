/** Splits a prayer where the voice makes a pause, so that the part being said can be marked. */
export function getSentences(text: string): string[] {
    if (!text) return [];
    return text.match(/[^.!?:]+([.!?:]+|\s*$)/g) ?? [text];
}

/** The first and the last sentence between two places in the text. */
export function sentencesBetween(text: string, from: number, to: number): { first: number; last: number } {
    let first = 0;
    let last = 0;
    let position = 0;
    getSentences(text).forEach((sentence, index) => {
        const at = text.indexOf(sentence, position);
        position = at + sentence.length;
        const begins = at + (sentence.length - sentence.trimStart().length);
        if (begins <= from) first = index;
        if (begins < to) last = index;
    });
    return { first, last: Math.max(first, last) };
}
