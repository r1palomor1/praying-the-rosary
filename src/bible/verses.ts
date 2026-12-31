/**
 * How a chapter stands on the page: its paragraphs, lines and verses, and which part of the voice each word belongs to.
 * The parts are those of `getChapterChunks`, because saved places count them.
 */
import { getChapterChunks } from '../utils/bibleParser';
import { plainText, type BibleParagraph } from '../utils/biblePassage';

/** Some words of one verse that the voice says in one part. */
export interface Piece {
    text: string;
    part: number;
    /** Where a verse begins: its number. */
    verse?: string;
}

export interface Line {
    /** How far a line of a poem stands to the right. */
    indent: number;
    pieces: Piece[];
}

export interface PageParagraph {
    kind: BibleParagraph['kind'];
    lines: Line[];
}

/** Never changes a word. The voice leaves out a few signs at the beginning of a sentence; on the page they are there. */
export function layOut(paragraphs: readonly BibleParagraph[]): PageParagraph[] {
    // Every letter and sign that is said, and in which part
    const said = getChapterChunks(plainText(paragraphs)).flatMap((chunk, part) => [...chunk.replace(/\s/g, '')].map((sign) => ({ sign, part })));
    let at = 0;

    return paragraphs.map(({ kind, verses }): PageParagraph => {
        if (kind === 'heading') return { kind, lines: verses.map(({ t }) => ({ indent: 0, pieces: [{ text: t, part: -1 }] })) };
        const lines: Line[] = [{ indent: 0, pieces: [] }];
        for (const { v, t } of verses) {
            let verse = v || undefined;
            t.split('\n').forEach((words, index) => {
                if (index > 0 && lines.at(-1)!.pieces.length > 0) lines.push({ indent: 0, pieces: [] });
                const line = lines.at(-1)!;
                if (line.pieces.length === 0) line.indent = /^\t*/.exec(words)![0].length;
                else if (words) words = ` ${words}`;
                for (const sign of words.replace(/\t/g, '')) {
                    // What is left out by the voice goes with what follows it
                    const part = said[Math.min(at, said.length - 1)]?.part ?? 0;
                    if (sign === said[at]?.sign) at++;
                    const last = line.pieces.at(-1);
                    const isSpace = !sign.trim();
                    if (last && verse === undefined && (isSpace || last.part === part)) last.text += sign;
                    else if (!isSpace) {
                        line.pieces.push({ text: sign, part, ...(verse && { verse }) });
                        verse = undefined;
                    } else if (last) last.text += sign;
                }
            });
        }
        return { kind, lines: lines.filter(({ pieces }) => pieces.length > 0) };
    });
}
