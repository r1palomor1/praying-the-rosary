import { runChain } from './_lib/chain.js';
import { isoDate, languageOf, nodeRoute, sendJson } from './_lib/http.js';
import { providers } from './_lib/readings/providers.js';
import { replyOf } from './_lib/readings/schema.js';

/** Another source may have the psalm a little later. */
const KEEP_INCOMPLETE = 'public, s-maxage=300';

/**
 * The readings of a day, from the first source that has them. It runs in Node.js and not at the edge:
 * Evangelizo refuses a question with the header `Forwarded`, and at the edge it always answered 400.
 */
export default nodeRoute({ failure: 'readings_unavailable' }, async ({ query }) => {
    const { data: day } = await runChain(providers, { date: isoDate(query.date), lang: languageOf(query.lang) });
    return sendJson(200, replyOf(day), { cache: day.complete || KEEP_INCOMPLETE });
});
