import { splitAfter } from './splitAfter';

/** Some browsers stop in the middle of a long text, so it is spoken in parts. */
const LONGEST = 200;

const joined = (pieces: string[]): string[] => {
    const parts: string[] = [];
    for (const piece of pieces) {
        const last = parts.at(-1);
        if (last !== undefined && last.length + 1 + piece.length <= LONGEST) parts[parts.length - 1] = `${last} ${piece}`;
        else parts.push(piece);
    }
    return parts;
};

/** Parts of at most 200 letters: whole sentences if possible, or else up to a comma, or else whole words. */
export function speechChunks(text: string): string[] {
    if (text.length <= LONGEST) return [text];
    const cut = (piece: string, [where, ...others]: RegExp[]): string[] =>
        piece.length <= LONGEST || !where ? [piece] : joined(splitAfter(piece, where).flatMap((part) => cut(part, others)));
    return cut(text.trim(), [/([.!?…]["”»)]?)\s+/gu, /([,;:])\s+/gu, /()\s+/gu]);
}
