import { leftSomething, withTrueQuotes } from './_lib/ai/answer.js';
import { askAI } from './_lib/ai/client.js';
import { aiRoute, oneOf, textOf } from './_lib/ai/route.js';
import { mentionsIn, openPassages } from './_lib/ai/scripture.js';
import { RequestError } from './_lib/http.js';
import { bibleBlock, together, translatorPrompt } from './_lib/prompts.js';
import { withoutSigns } from '../src/utils/aiSigns.js';

const MOST_LETTERS = 12_000;
const MOST_TEXTS = 6;

const read = ({ text, texts, from, to }) => {
    const all = texts ?? [text];
    if (!Array.isArray(all) || all.length > MOST_TEXTS) throw new RequestError();
    all.forEach((one) => textOf(one, MOST_LETTERS));
    if (!all.some((one) => one?.trim()) || all.join('').length > MOST_LETTERS) throw new RequestError();
    const language = oneOf(to, ['en', 'es']);
    oneOf(from, [language === 'es' ? 'en' : 'es']);
    return { texts: all.map((one) => withoutSigns(one ?? '')), isList: texts !== undefined, language };
};

const paragraphs = (text) => text.trim().split(/\n\s*\n/).length;

/** What stands below each number. Nothing when one of them is missing, or a paragraph of it. */
function partsOf(answer, originals) {
    const numbered = answer.split(/^\s*\[\[\d+\]\][ \t]*\n?/m).slice(1).map((part) => part.trim());
    // A single text may come back without its number
    const parts = numbered.length === 0 && originals.length === 1 ? [answer.trim()] : numbered;
    const isWhole = parts.length === originals.length && parts.every((part, index) => part && paragraphs(part) === paragraphs(originals[index]));
    return isWhole ? parts : undefined;
}

/** All texts in one request: a translation is short of words, and the free answers of a day are counted. */
export default aiRoute(
    { name: 'translate', kind: 'translate', failure: 'translation_unavailable', fields: ['text', 'texts', 'from', 'to'] },
    read,
    async ({ texts, isList, language }, { request, models }) => {
        const originals = texts.filter((text) => text.trim()).map((text) => text.trim());
        // A verse is not translated. It is taken from our Bible in the other language
        const passages = await openPassages(mentionsIn(originals.join('\n')), language, request);
        // Kept for the case that every model leaves something: most of it is translated, and that is better than nothing
        let almost;
        const isGood = (text) => {
            if (!partsOf(text, originals)) return false;
            if (!leftSomething(text, originals, language)) return true;
            almost ??= text;
            return false;
        };
        const { text: answer, source, tried } = await askAI([
            { role: 'system', content: translatorPrompt(language) },
            { role: 'user', content: together(bibleBlock(passages), originals.map((text, index) => `[[${index + 1}]]\n${text}`).join('\n')) },
        ], {
            language,
            maxTokens: Math.min(4_000, Math.ceil(originals.join('').length / 2.5) + 200),
            temperature: 0.2,
            models,
            isGood,
        }).catch((error) => {
            if (!almost) throw error;
            return { text: almost, source: 'almost', tried: error.tried };
        });

        const parts = partsOf(answer, originals).map((part) => withTrueQuotes(part, passages, originals));
        const translated = texts.map((text) => (text.trim() ? parts.shift() : ''));
        return { body: { translated: isList ? translated : translated[0] }, source, tried };
    },
);
