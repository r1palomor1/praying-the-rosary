import { splitAfter } from './splitAfter';

/** Some browsers stop in the middle of a long text, so it is spoken in parts. */
const LONGEST = 200;

const joined = (pieces: string[], first: number): string[] => {
    const parts: string[] = [];
    for (const piece of pieces) {
        const last = parts.at(-1);
        if (last !== undefined && last.length + 1 + piece.length <= (parts.length > 1 ? LONGEST : first)) parts[parts.length - 1] = `${last} ${piece}`;
        else parts.push(piece);
    }
    return parts;
};

/**
 * Parts of at most 200 letters: whole sentences if possible, or else up to a comma, or else whole words.
 * `first`: the first one is shorter than this if a sentence or a comma allows it.
 */
export function speechChunks(text: string, first = LONGEST): string[] {
    if (text.length <= first) return [text];
    const cut = (piece: string, [where, ...others]: RegExp[], wanted: number): string[] => {
        const longest = others.length > 0 ? wanted : LONGEST;
        return piece.length <= longest || !where ? [piece] : joined(splitAfter(piece, where).flatMap((part, index) => cut(part, others, index === 0 ? longest : LONGEST)), longest);
    };
    return cut(text.trim(), [/([.!?…]["”»)]?)\s+/gu, /([,;:])\s+/gu, /()\s+/gu], first);
}
