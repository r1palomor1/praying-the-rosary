import { askProvider } from './_lib/chain.js';
import { nodeRoute, sendJson } from './_lib/http.js';
import { sources } from './_lib/sources.js';

const KEEP_SECONDS = 600;
/** In memory too, because an address with another ending gets past the cache of Vercel. */
let last = null;
export const forgetHealth = () => { last = null; };

const FIVE_HOURS_MS = 5 * 3_600_000;
/** The USCCB publishes a day at half past four in the morning, in New York. Until five it is still the day before. */
const publishedDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() - FIVE_HOURS_MS);

/** Only whether there is a key. A question would use up the free answers of the day. */
function stateOfAI() {
    const hasKey = Boolean((process.env.HUGGINGFACE_API_KEY || process.env.HUGGING_FACE_API_KEY)?.trim());
    return { id: 'ai-hugging-face', ok: hasKey ? null : false, ms: 0, reason: hasKey ? 'not_checked' : 'not_configured' };
}

async function check() {
    const asked = await Promise.all(sources.map((source) => askProvider(source, { date: publishedDay() })));
    return {
        checkedAt: new Date().toISOString(),
        sources: [...asked.map(({ id, outcome, ms }) => (outcome === 'ok' ? { id, ok: true, ms } : { id, ok: false, ms, reason: outcome })), stateOfAI()],
    };
}

/**
 * How each source is doing right now. The calendar is not here: the app works it out itself.
 * It runs in Node.js like the readings, so that it sees what they see.
 */
export default nodeRoute({ failure: 'health_unavailable' }, async () => {
    if (!last || Date.now() - last.at >= KEEP_SECONDS * 1000) last = { at: Date.now(), report: check() };
    return sendJson(200, await last.report, { cache: `public, s-maxage=${KEEP_SECONDS}` });
});
