/** Provider 2: Evangelizo (dailygospel.org). It has 30 days either side of today, but no Alleluia. */
import * as cheerio from 'cheerio';
import { fetchFrom, SourceError } from '../http.js';
import { dayFrom, daysFromToday, linesOf, tidy, validateDay, withoutLineBreaks } from './schema.js';

const EDITIONS = {
    en: { code: 'AM', url: 'https://dailygospel.org/AM/gospel' },
    es: { code: 'SP', url: 'https://evangeliodeldia.org/SP/gospel' },
};

/** Its answers are pieces of a page. For a wrong question it sends a page about itself. */
function open(answer) {
    if (answer.includes('Reader Evangelizo')) throw new SourceError('empty');
    return cheerio.load(`<main>${withoutLineBreaks(answer)}</main>`);
}

/** The answer with one text ends with two lines: the copyright of the text, and a link to the site. */
export function readCopyright(answer) {
    const $ = open(answer);
    return $('main a').length > 0 ? linesOf($, $('main')).split('\n').at(-2) ?? '' : '';
}

const BOOK = /^(Holy Gospel of Jesus Christ according to Saint |Book of (the )?|Evangelio según San(ta)? |Libro (de los |de las |de la |del |de ))/i;

/**
 * "Book of Genesis 15,1-6.21,1-3." is Genesis 15:1-6; 21:1-3, and in Spanish Génesis 15, 1-6; 21, 1-3.
 * A psalm has two numbers. English Bibles have the first one, so only Spanish keeps both.
 */
export function readCitation(title, lang) {
    const [, book, numbers] = /^(.*?)\s+(\d[\d(),.a-z\s-]*)$/i.exec(tidy(title)) ?? [];
    if (!book) return tidy(title);
    const [colon, comma] = lang === 'es' ? [', ', '. '] : [':', ', '];
    const verses = numbers.replace(/\s/g, '').split('.').filter(Boolean).map((part, index) => {
        const isChapter = part.includes(',');
        const words = part.replace(',', colon).replace(/\((\d+)\)/, lang === 'es' ? ' ($1)' : '');
        return index === 0 ? words : `${isChapter ? '; ' : comma}${words}`;
    }).join('');
    return `${book.replace(BOOK, '').replace(/^Psalms$/, 'Psalm')} ${verses}`;
}

/** The first text is the first reading, the last one the Gospel. Between them are a psalm or canticle, and perhaps a letter. */
function kindOf(name, index, count) {
    if (index === 0) return 'first';
    if (index === count - 1) return 'gospel';
    return index === 2 || /letter|carta|epístola|revelation|apocalipsis/i.test(name) ? 'second' : 'psalm';
}

/** The title of the day, and then each text below its own title: "Book of Genesis <font>15,1-6.21,1-3.</font>". */
export function parseDay(answer, { date, lang }, copyright) {
    const $ = open(answer);
    // Marks the lines with a title, which linesOf would make like all others
    $('font').each((_, numbers) => { $(numbers).text(`\u241E${$(numbers).text()}`); });
    const [heading, ...lines] = linesOf($, $('main')).split('\n');
    // "The Holy Family - Feast": the app writes the rank itself
    const title = heading.replace(/ - (solemnity|feast|(optional )?memorial|solemnidad|fiesta|memoria)( .*)?$/i, '');
    const texts = [];
    for (const line of lines) {
        if (line.includes('\u241E')) texts.push({ name: line.replace('\u241E', ''), lines: [] });
        else texts.at(-1)?.lines.push(line);
    }
    return dayFrom({
        date,
        lang,
        title,
        source: { id: 'evangelizo', name: 'Evangelizo', url: EDITIONS[lang].url, copyright },
        readings: texts.map(({ name, lines: words }, index) => ({ kind: kindOf(name, index, texts.length), citation: readCitation(name, lang), text: words.join('\n') })),
    });
}

/** Two questions, and not one for each text: it refuses an app that asks too often. */
async function load(input, options) {
    const ask = async (query) => {
        const response = await fetchFrom(`https://feed.evangelizo.org/v2/reader.php?${new URLSearchParams({ date: input.date.replaceAll('-', ''), lang: EDITIONS[input.lang].code, ...query })}`, options);
        return response.text();
    };
    const [day, gospel] = await Promise.all([ask({ type: 'all' }), ask({ type: 'reading', content: 'GSP' })]);
    return parseDay(day, input, readCopyright(gospel));
}

export const evangelizo = {
    id: 'evangelizo',
    timeoutMs: 5000,
    supports: ({ date }) => Math.abs(daysFromToday(date)) < 30,
    load,
    validate: validateDay,
};
