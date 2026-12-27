/** Every source outside the app, as providers for the chain (see chain.js). The health route asks each one. */
import { chapterAddress } from '../bible.js';
import { fetchFrom } from './http.js';
import { providers } from './readings/providers.js';

const LANGUAGES = ['en', 'es'];
/** Once is enough here: a health check tells how a source is, it does not repair anything. */
const once = (options) => ({ ...options, retries: 0 });

const bible = {
    id: 'bible',
    timeoutMs: 5000,
    load: async ({ lang }, options) => (await fetchFrom(chapterAddress(lang === 'es' ? 'juan' : 'john', 1, lang), options)).json(),
    validate: ({ data }) => (Array.isArray(data) && data.length > 0 ? null : 'empty'),
};

/** One for each source and language: a source may fail in only one of them. `load` gets `{ date }`, as YYYY-MM-DD. */
export const sources = [...providers, bible].flatMap(({ id, timeoutMs, load, validate }) =>
    LANGUAGES.map((lang) => ({
        id: `${id}-${lang}`,
        timeoutMs,
        supports: () => true,
        load: ({ date }, options) => load({ date, lang }, once(options)),
        validate: (data, { date }) => validate(data, { date, lang }),
    })),
);
