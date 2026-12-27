/** Every source outside the app, as providers for the chain (see chain.js). The health route asks each one. */
import { chapterAddress } from '../bible.js';
import { loadUsccbPage } from '../readings.js';
import { loadVaticanDay } from '../vatican-reflection.js';
import { fetchFrom } from './http.js';

const DAY_MS = 86_400_000;
const LANGUAGES = ['en', 'es'];
/** Once is enough here: a health check tells how a source is, it does not repair anything. */
const once = (options) => ({ ...options, retries: 0 });
const textFrom = async (url, options) => (await fetchFrom(url, once(options))).text();

const readings = [
    {
        id: 'usccb-page',
        load: (input, options) => loadUsccbPage(input, once(options)),
        validate: (day) => (day.readings.length > 0 ? null : 'empty'),
    },
    {
        id: 'usccb-feed',
        load: ({ lang }, options) => textFrom(`https://bible.usccb.org/${lang === 'es' ? 'lecturas' : 'readings'}.rss`, options),
        validate(feed, { date }) {
            const dates = [...feed.matchAll(/<pubDate>([^<]+)/g)].map(([, published]) => Date.parse(published)).filter(Number.isFinite);
            if (dates.length === 0) return 'empty';
            return Date.parse(date) - Math.max(...dates) < 2 * DAY_MS ? null : 'wrong_date';
        },
    },
    {
        id: 'evangelizo',
        load: ({ date, lang }, options) =>
            textFrom(`https://feed.evangelizo.org/v2/reader.php?date=${date.replaceAll('-', '')}&type=reading&content=GSP&lang=${lang === 'es' ? 'SP' : 'AM'}`, options),
        // For a day it does not have, it sends a page about itself
        validate: (gospel) => (gospel.length >= 80 && !gospel.includes('Reader Evangelizo') ? null : 'empty'),
    },
    {
        id: 'vatican-news',
        load: (input, options) => loadVaticanDay(input, once(options)),
        validate: (day) => (day.readings.length > 0 ? null : 'empty'),
    },
];

const bible = {
    id: 'bible',
    load: async ({ lang }, options) => (await fetchFrom(chapterAddress(lang === 'es' ? 'juan' : 'john', 1, lang), once(options))).json(),
    validate: ({ data }) => (Array.isArray(data) && data.length > 0 ? null : 'empty'),
};

/** One for each source and language: a source may fail in only one of them. `load` gets `{ date }`, as YYYY-MM-DD. */
export const sources = [...readings, bible].flatMap(({ id, load, validate }) =>
    LANGUAGES.map((lang) => ({
        id: `${id}-${lang}`,
        timeoutMs: 5000,
        supports: () => true,
        load: ({ date }, options) => load({ date, lang }, options),
        validate: (data, { date }) => validate(data, { date, lang }),
    })),
);
