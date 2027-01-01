import { placesToCheck, withTrueQuotes } from './_lib/ai/answer.js';
import { askAI } from './_lib/ai/client.js';
import { aboutTheDay, aiRoute, dayOf, helpFor, oneOf, textOf, withHelp } from './_lib/ai/route.js';
import { openPassages, passagesFor } from './_lib/ai/scripture.js';
import { languageOf, RequestError } from './_lib/http.js';
import { bibleBlock, companionPrompt, line, notesBlock, together } from './_lib/prompts.js';

const MOST = { question: 1_000, topic: 300, notes: 6_000, messages: 6, message: 1_200 };
const MAX_TOKENS = 700;
/** Where the app asks from. "General" has no passage. */
const PLACES = ['Rosary', 'Bible in a Year', 'Daily Readings', 'Words of the Pope', 'Sacred Prayers', 'Home Screen'];
/** What the app writes itself about a mystery. Versions before January 2027 did not say where they ask from. */
const OWN_NOTES = /^(Mystery|Title): /;

function historyOf(value) {
    const messages = value ?? [];
    if (!Array.isArray(messages) || messages.length > MOST.messages) throw new RequestError();
    return messages.map((message) => ({
        role: oneOf(message?.role, ['user', 'ai']) === 'ai' ? 'assistant' : 'user',
        content: textOf(message.content, 20_000, { isNeeded: true }).slice(0, MOST.message),
    }));
}

const read = ({ mysteryName, contextStr, language, userPrompt, source, history, date }) => {
    const place = source === undefined ? undefined : oneOf(source, PLACES);
    const notes = textOf(contextStr, 50_000);
    return {
        language: languageOf(language),
        question: textOf(userPrompt, MOST.question, { isNeeded: true }),
        topic: textOf(mysteryName, MOST.topic),
        // The texts of the USCCB and of Vatican News never go to a model. Only what the app itself says about a mystery
        notes: place === 'Rosary' || (place === undefined && OWN_NOTES.test(notes)) ? notes.slice(0, MOST.notes) : '',
        isOfMass: place === 'Daily Readings' || place === 'Words of the Pope',
        history: historyOf(history),
        date: dayOf(date),
        isOldApp: place === undefined,
    };
};

export default aiRoute(
    { name: 'ai-chat', kind: 'ask', failure: 'ai_unavailable', fields: ['mysteryName', 'contextStr', 'language', 'userPrompt', 'source', 'history', 'date'],
        atOnce: ({ question, language }) => helpFor(question, language) },
    read,
    async ({ language, question, topic, notes, isOfMass, history, date, isOldApp }, { request, models }) => {
        // What was asked about before may be meant again: "And what does the next verse say?"
        const earlier = history.filter(({ role }) => role === 'user').map(({ content }) => content);
        const [passages, today] = await Promise.all([
            openPassages(passagesFor({ topic: topic || notes, question: [question, ...earlier].join('\n'), isOfMass }), language, request),
            aboutTheDay(date, language, request),
        ]);
        const { text, source, tried } = await askAI([
            { role: 'system', content: companionPrompt(language) },
            ...history,
            { role: 'user', content: together(line('today', today, language), line('topic', topic, language), bibleBlock(passages), notesBlock(notes), line('question', question, language)) },
        ], { language, maxTokens: MAX_TOKENS, models });

        const more = await openPassages(placesToCheck(text, passages.map(({ ref }) => ref)), language, request);
        const answer = withTrueQuotes(text, [...passages, ...more], [question, topic, notes, ...earlier]);
        return { body: { response: isOldApp ? withHelp(question, language, answer) : answer }, source, tried };
    },
);
