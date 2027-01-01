import { placesToCheck, withTrueQuotes } from './_lib/ai/answer.js';
import { askAI } from './_lib/ai/client.js';
import { aboutTheDay, aiRoute, dayOf, helpFor, oneOf, textOf, withHelp } from './_lib/ai/route.js';
import { openPassages, passagesFor } from './_lib/ai/scripture.js';
import { languageOf } from './_lib/http.js';
import { bibleBlock, knownStyles, line, preacherPrompt, together } from './_lib/prompts.js';

const MOST_LETTERS = 4_000;
const TOKENS = { short: 600, medium: 1_200, long: 2_500 };
/** "Gospel — Luke 2:22-40", as the app writes a reading of the Mass. */
const READING = /^([^—\n]{1,80}) — ([^—\n]{1,120})$/;

const read = ({ sourceText, mode, tone, duration, language, date }) => ({
    theme: textOf(sourceText, MOST_LETTERS, { isNeeded: true }).trim(),
    mode: oneOf(mode, knownStyles.mode, 'standard'),
    tone: oneOf(tone, knownStyles.tone, 'pastoral'),
    duration: oneOf(duration, knownStyles.duration, 'medium'),
    language: languageOf(language),
    date: dayOf(date),
});

export default aiRoute(
    { name: 'sermon', kind: 'ask', failure: 'ai_unavailable', fields: ['sourceText', 'mode', 'tone', 'duration', 'language', 'date'],
        atOnce: ({ theme, language }) => helpFor(theme, language) },
    read,
    async ({ theme, mode, tone, duration, language, date }, { request, models }) => {
        const [, , citation] = READING.exec(theme) ?? [];
        const [passages, today] = await Promise.all([
            openPassages(citation ? passagesFor({ topic: citation, isOfMass: true }) : passagesFor({ question: theme }), language, request),
            aboutTheDay(date, language, request),
        ]);
        const { text, source, tried } = await askAI([
            { role: 'system', content: preacherPrompt({ mode, tone, duration, language }) },
            { role: 'user', content: together(line('today', today, language), line('theme', theme, language), bibleBlock(passages)) },
        ], { language, maxTokens: TOKENS[duration], temperature: mode === 'abstract' ? 0.85 : 0.7, headStartMs: duration === 'long' ? 22_000 : 15_000, models });

        const more = await openPassages(placesToCheck(text, passages.map(({ ref }) => ref)), language, request);
        const answer = withTrueQuotes(text, [...passages, ...more], [theme]);
        // Only versions of the app from before January 2027 send no date
        return { body: { response: date ? answer : withHelp(theme, language, answer) }, source, tried };
    },
);
