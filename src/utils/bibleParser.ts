export interface Chapter {
    title: string;
    text: string;
}

// Broaden punctuation to include colons, semicolons, and newlines to prevent Safari cutoffs
const SENTENCES = /[^.!?\n:;]+[.!?\n:;]+|[^.!?\n:;]+$/g;
/** The marks that close a sentence stay with it: “Follow me.” */
const SENTENCES_WITH_QUOTES = /[^.!?\n:;]+[.!?\n:;]+[”’»)\].!?,:;]*|[^.!?\n:;]+$/g;

export const chunkBibleText = (text: string, maxLength: number = 200, parts = SENTENCES): string[] => {
    const sentences = text.match(parts) || [text];
    const chunks: string[] = [];
    let currentChunk = '';

    sentences.forEach(sentence => {
        if (currentChunk.length + sentence.length > maxLength) {
            if (currentChunk) chunks.push(currentChunk.trim());
            currentChunk = sentence;
        } else {
            currentChunk += sentence;
        }
    });
    if (currentChunk) chunks.push(currentChunk.trim());

    // Final safety net: slice chunks strictly exceeding 250 characters if they lacked any delimiters
    return chunks.flatMap(chunk => {
        if (chunk.length <= 250) return [chunk];
        return chunk.match(/.{1,250}(?:\s|$)|.{1,250}/g) || [chunk];
    });
};

/** The words of the Bible as they are, without the numbers of the verses. */
export const chunksOfParagraph = (paragraph: string): string[] => chunkBibleText(paragraph.replace(/\[\d+\]\s*/g, ''), 200, SENTENCES_WITH_QUOTES);

/** Square brackets stand around the additions to Esther. The voice leaves them out. */
export const forVoice = (chunk: string): string => chunk.replace(/[[\]]/g, '');

/** What the voice says before a chapter: "Acts, 1", "Proverbs, 26, verses 24 to 26". */
export const chapterNameForVoice = (title: string, language: string): string => {
    const [verses, to, verse] = language === 'es' ? ['versículos', 'al', 'versículo'] : ['verses', 'to', 'verse'];
    return title.replace(/(Chapter|Capítulo)\s*/gi, '').trim()
        .replace(/(\p{L})\s+(\d)/u, '$1, $2')
        .replace(/:(\d+)-(\d+)/, `, ${verses} $1 ${to} $2`)
        .replace(/:(\d+)/, `, ${verse} $1`);
};

export const getChapterChunks = (text: string): string[] => {
    const paragraphs = text.split('\n').filter(p => p.trim() !== '');
    const chunks: string[] = [];
    paragraphs.forEach(p => {
        const cleanP = p.replace(/###\s*/g, '').trim();
        if (!cleanP) return;
        if (p.startsWith('###')) return; // Headers are not part of body chunks

        chunks.push(...chunksOfParagraph(cleanP));
    });
    return chunks;
};

/**
 * The last part of a chapter that was heard, or -1. A place in the text of an earlier edition may lie behind the end
 * of this one: then the chapter begins again. The last part itself is never a place, because after it the chapter is read.
 */
export const placeIn = (text: string, saved: number): number => (saved < getChapterChunks(text).length - 1 ? saved : -1);

/** Which verse a response is from: "R. (17b)", "R. (cf. 1)", "R. (see Luke 21:28)". It is not part of the prayer. */
export const withoutVerseOfResponse = (text: string) => text.replace(/(R\.|R\/\.)\s*\([^()\n]*\d[^()\n]*\)\s*/g, '$1 ');

export const getDailyReadingChunks = (text: string, language: string): string[] => {
    let cleanText = text.replace(/\u003cbr\s*\/?\u003e/gi, '\n');
    cleanText = withoutVerseOfResponse(cleanText);

    const lines = cleanText.split('\n');
    const chunks: string[] = [];
    lines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed) return;

        let clean = trimmed
            .replace(/<[^>]+>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>');
        // Strip bracket verse numbers e.g. [1]
        clean = clean.replace(/\[\s*\d+\s*\]/g, '');
        // Strip parenthesis scripture citations e.g. (40:5a) or (12)
        clean = clean.replace(/\(\d+.*?\)/g, '');
        
        const responseWord = language === 'es' ? 'Respuesta.' : 'Response.';
        clean = clean.replace(/R\.|R\/\./g, responseWord);

        chunks.push(...chunkBibleText(clean));
    });
    return chunks;
};

/**
 * The same for a reading of the Mass. Its place can be from another text of the same passage, such as the official one
 * after the one of our Bible. Behind the end, everything would be passed over in silence, and it would never count as read.
 */
export const placeInReading = (text: string, language: string, saved: number): number => (saved < getDailyReadingChunks(text, language).length - 1 ? saved : -1);
