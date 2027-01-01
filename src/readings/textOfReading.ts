/** How the words of a reading stand on the page, and which part of the voice each of them belongs to. */
import type { Language } from '../types';
import { chunksOfLine, linesOfReading, responseWord } from '../utils/bibleParser';

export interface ReadingLine {
    /** "R. ..." in a psalm: what the people answer. */
    isResponse: boolean;
    /** `part` counts as in `getDailyReadingChunks`. */
    pieces: { text: string; part: number }[];
}

export function layOutReading(text: string, language: Language): ReadingLine[] {
    let part = 0;
    return linesOfReading(text).map((line) => {
        const pieces = chunksOfLine(line, language).map((chunk) => ({ text: line.includes('R.') ? chunk.replaceAll(responseWord(language), 'R.') : chunk, part: part++ }));
        // The voice leaves out the signs before the first word, such as "..."
        const before = pieces.length > 0 ? line.indexOf(pieces[0].text) : 0;
        if (before > 0) pieces[0].text = line.slice(0, before).trimStart() + pieces[0].text;
        return { isResponse: line.startsWith('R. '), pieces };
    }).filter(({ pieces }) => pieces.length > 0);
}

/** The first words, for the card of a reading. Of a psalm it is what the people answer. */
export function beginningOf(text: string): string {
    const lines = linesOfReading(text);
    // "Alleluia" itself is always the same
    const response = lines.find((line) => line.startsWith('R. ') && !/all?eluia|aleluya/i.test(line));
    const words = lines[0]?.startsWith('R. ') && response ? response.slice(3) : lines.filter((line) => !line.startsWith('R. ')).slice(0, 4).join(' ');
    return words.length > 140 ? `${words.slice(0, 140).replace(/[\s.,;:]+\S*$/, '')}…` : words;
}
