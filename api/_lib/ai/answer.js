/** What a model wrote, made ready for the app: only the answer, only plain text, and only true quotations. */
import { withoutSigns } from '../../../src/utils/aiSigns.js';
import { mentionsIn } from './scripture.js';

/** Some models write down how they think before they answer. */
const withoutThinking = (text) => text
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .replace(/^[\s\S]*<\/think(?:ing)?>/i, '')
    .replace(/<think(?:ing)?>[\s\S]*$/i, '')
    .replace(/<\|[^|>]*\|>/g, '');

/** The app shows plain text, and the voices read every sign. So the signs of Markdown go, and the lines and lists stay. */
export const cleanAnswer = (text) => withoutSigns(withoutThinking(text).replace(/\r\n?/g, '\n'))
    // The numbers of the verses, as they stand in the passages. Not the [[1]] of a translation
    .replace(/(?<!\[)\[\d{1,3}\](?!\])[ \t]*/g, '')
    .replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*[*•+][ \t]+/gm, '- ')
    .replace(/\*{1,3}(?=\S)([^*\n]*?\S)\*{1,3}/g, '$1')
    .replace(/(?<![\p{L}\d_])_{1,3}(?=\S)([^_\n]*?\S)_{1,3}(?![\p{L}\d_])/gu, '$1')
    .replace(/`+/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** For an answer that was cut off by the limit of its length. Empty when there is not one full sentence. */
export const upToLastSentence = (text) => /^[\s\S]*[.!?…]["”»'’)]*(?=\s|$)/.exec(text)?.[0].trim() ?? '';

const COMMON = {
    en: new Set('the and of to is that for with in his he we you this are be it not from who as by our'.split(' ')),
    es: new Set('el la los las de que y en un una por con para se su es del al lo nos no más como este esta'.split(' ')),
};
const wordsOf = (text) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** Counts the small words of both languages. A text with almost none of them is too short to tell, and passes. */
export function isInLanguage(text, language) {
    const words = wordsOf(text);
    const [own, other] = [language, language === 'es' ? 'en' : 'es'].map((code) => words.filter((word) => COMMON[code].has(word)).length);
    return own + other < 4 || own > other;
}

// ─── Quotations ────────────────────────────────────────────────────────────

const plain = (word) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** The words of a text and where they stand in it. The numbers of the verses are left out. */
const tokensOf = (text) => [...text.matchAll(/\[\d+\]|\p{L}[\p{L}\p{M}]*|\d+/gu)]
    .filter(([word]) => !word.startsWith('['))
    .map(({ 0: word, index }) => ({ word: plain(word), from: index, to: index + word.length }));
const asLine = (tokens) => ` ${tokens.map(({ word }) => word).join(' ')} `;

/** "..." leaves something out, so each piece has to be there. */
const standsIn = (quote, lines) => {
    const pieces = quote.split(/…|\.{3}/).map((piece) => asLine(tokensOf(piece))).filter((piece) => piece.trim());
    return lines.some((line) => pieces.every((piece) => line.includes(piece)));
};

/** Of the quoted words, so many have to be in our Bible too. Otherwise it is not the same place. */
const ALIKE = 0.6;

/** The words of our Bible for a quotation that was written in the words of another one. Nothing when the place is another. */
function ourWordsFor(quote, text) {
    const asked = tokensOf(quote).map(({ word }) => word);
    const tokens = tokensOf(text);
    let best = { score: ALIKE, from: -1, to: -1 };
    for (let from = 0; from < tokens.length; from++) {
        if (!asked.includes(tokens[from].word)) continue;
        const left = [...asked];
        let same = 0;
        for (let to = from; to < Math.min(tokens.length, from + Math.ceil(asked.length * 1.5)); to++) {
            const at = left.indexOf(tokens[to].word);
            if (at < 0) continue;
            left.splice(at, 1);
            same++;
            const score = same / Math.max(asked.length, to - from + 1);
            if (score > best.score) best = { score, from: tokens[from].from, to: tokens[to].to };
        }
    }
    return best.from < 0 ? undefined : text.slice(best.from, best.to).replace(/\s*\[\d+\]\s*/g, ' ').replace(/[“”"«»]/g, '').replace(/\s+/g, ' ').trim();
}

/** So many words in a row are the same in the text and in its translation. Fewer can be a name. */
const A_ROW = 5;

/**
 * Whether a translation left something as it was, most often a verse. Latin may stay: it has none of the small words.
 * @param {string} text
 * @param {readonly string[]} originals
 * @param {'en' | 'es'} language Of the translation
 */
export function leftSomething(text, originals, language) {
    const lines = originals.map((original) => asLine(tokensOf(original)));
    const tokens = tokensOf(text);
    const small = (row, code) => new Set(row.map(({ word }) => word).filter((word) => COMMON[code].has(word))).size;
    return tokens.some((_, at) => {
        const row = tokens.slice(at, at + A_ROW);
        const others = small(row, language === 'es' ? 'en' : 'es');
        return row.length === A_ROW && others >= 2 && others > small(row, language) && lines.some((line) => line.includes(asLine(row)));
    });
}

const QUOTED = /“([^“”\n]+)”|«([^«»\n]+)»|"([^"\n]+)"/g;
/** So few words are a term and not a quotation. */
const A_TERM = 3;

/**
 * Marks of quotation stand only around words that are really there: in our Bible, or in what the person wrote. The words
 * of another translation become the words of ours. Everything else is the model's own telling, and loses the marks.
 * @param {string} text
 * @param {readonly { text: string }[]} passages
 * @param {readonly string[]} [others]
 */
export function withTrueQuotes(text, passages, others = []) {
    const lines = [...passages.map((passage) => passage.text), ...others].map((known) => asLine(tokensOf(known)));
    return text.replace(QUOTED, (whole, curly, angled, straight) => {
        const quote = curly ?? angled ?? straight;
        if (tokensOf(quote).length <= A_TERM || standsIn(quote, lines)) return whole;
        const ours = passages.map((passage) => ourWordsFor(quote, passage.text)).find(Boolean);
        if (!ours) return quote;
        const end = /[.,;!?]$/.exec(quote)?.[0] ?? '';
        return whole[0] + ours + end + whole.at(-1);
    });
}

/** The places that an answer names, and that were not given to the model. They are looked up before the quotations are checked. */
export const placesToCheck = (text, known) => (text.search(QUOTED) < 0 ? [] : mentionsIn(text).filter((ref) =>
    !known.some(({ book, chapter, fromVerse = 1, toVerse = Infinity }) => book === ref.book && chapter === ref.chapter && fromVerse <= (ref.fromVerse ?? 1) && toVerse >= (ref.toVerse ?? Infinity))));
