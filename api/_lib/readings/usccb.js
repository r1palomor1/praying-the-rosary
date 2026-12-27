/** Provider 1: the news feeds of the USCCB. They are meant to be shown elsewhere, with their copyright line. */
import * as cheerio from 'cheerio';
import { fetchFrom, SourceError } from '../http.js';
import { dayFrom, daysFromToday, linesOf, tidy, tidyCitation, validateDay, withoutLineBreaks } from './schema.js';

const FEEDS = { en: 'https://bible.usccb.org/readings.rss', es: 'https://bible.usccb.org/lecturas.rss' };

/** How a heading begins. In English the citation is a link in the heading, in Spanish it just follows. */
const HEADINGS = [
    ['alternative', /^(or|o bien)\b/i],
    ['sequence', /^(sequence|secuencia)\b/i],
    ['acclamation', /^(alleluia|(verse|acclamation) before the gospel|gospel acclamation|aclamación( antes del evangelio)?|versículo antes del evangelio|aleluya)(?![a-z])/i],
    ['psalm', /^(responsorial (psalm|canticle)|psalm|canticle|salmo responsorial|cántico( responsorial)?)\b/i],
    ['gospel', /^(gospel|evangelio)\b/i],
    ['first', /^(reading (1|I)|first reading|primera lectura|lectura (1|I))\b/i],
    ['second', /^(reading (2|II)|second reading|segunda lectura|lectura (2|II))\b/i],
    // The Easter Vigil has up to nine readings
    ['other', /^(reading (\d|[IVX]+)|epistle|(tercera|cuarta|quinta|sexta|séptima) lectura|lectura (\d|[IVX]+)|epístola)\b/i],
];

/**
 * Alone on its line: "Or", and after it often the citation of the other reading. In a psalm the "Or" may be
 * missing. "Or again:" is not one of them: it is a line of the Letter to the Hebrews.
 */
const OR = /^(or|o bien):?$/i;
const CITATION = /^(cfr?\. )?(\d )?\p{Lu}[\p{L} ]{2,40}? ?\d+ ?[:,] ?\d[\d\s,.;:a-z–—-]*$/u;

/** The first one is the reading itself, the others can be read in its place. */
function versionsIn(text) {
    const versions = [{ citation: '', lines: [] }];
    for (const line of text.split('\n')) {
        const current = versions.at(-1);
        if (OR.test(line)) versions.push({ citation: '', lines: [] });
        else if (!CITATION.test(line)) current.lines.push(line);
        else if (current.lines.length === 0) current.citation = line;
        else versions.push({ citation: line, lines: [] });
    }
    return versions.map(({ citation, lines }) => ({ citation: tidyCitation(citation), text: lines.join('\n') })).filter(({ text: words }) => words);
}

function readHeading($, heading) {
    const whole = tidy(heading.text()).replaceAll('\n', ' ').replace(/^(at the mass|en la misa)[\s:–-]*/i, '');
    const linked = tidy(heading.find('a').text());
    const label = linked ? whole.slice(0, whole.lastIndexOf(linked)).trim() : whole;
    const known = HEADINGS.map(([name, pattern]) => [name, pattern.exec(label)?.[0]]).find(([, found]) => found);
    if (!known && CITATION.test(label)) return { kind: 'alternative', citation: tidyCitation(label) };
    const [kind, words] = known ?? ['other', label];
    return {
        kind,
        citation: tidyCitation(linked || label.slice(words.length).replace(/^[\s:–-]+/, '')),
        ...(kind === 'other' && { title: words }),
        // In Lent there is no Alleluia
        ...(kind === 'acclamation' && /^(verse|acclamation|gospel)/i.test(words) && { title: 'Verse Before the Gospel' }),
    };
}

function readEntry(html) {
    const $ = cheerio.load(withoutLineBreaks(html));
    const notice = $('p').filter((_, p) => /copyright|all rights reserved/i.test($(p).text())).last();
    const copyright = tidy(notice.text());
    notice.remove();

    const readings = [];
    for (const element of $('h4').toArray()) {
        const heading = $(element);
        const { kind, ...rest } = readHeading($, heading);
        const [first, ...others] = versionsIn(linesOf($, heading.nextUntil('h4')));
        if (!first) continue;
        if (kind !== 'alternative') readings.push({ kind, ...rest, text: first.text, alternatives: others });
        else readings.at(-1)?.alternatives.push({ citation: rest.citation || first.citation, text: first.text }, ...others);
    }
    return { copyright, readings };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The day as it is written, in the time of the USCCB. */
function writtenDay(published) {
    const [, day, month, year] = /(\d{1,2}) (\w{3})\w* (\d{4})/.exec(published) ?? [];
    return day && `${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Christmas has one entry with only links, and one for each of its Masses. */
const rankOf = (link) => (/\d\.cfm$/i.test(link) ? 0 : /-day\.cfm$/i.test(link) ? 1 : 2);

export function parseFeed(xml, { date, lang }) {
    const $ = cheerio.load(xml, { xml: true });
    const entries = $('item').toArray().map((item) => {
        const words = (name) => $(item).children(name).text().trim();
        return { day: writtenDay(words('pubDate')), link: words('link'), title: words('title'), html: words('description') };
    });
    if (entries.length === 0) throw new SourceError('empty');
    const ofDay = entries.filter(({ day }) => day === date).sort((a, b) => rankOf(a.link) - rankOf(b.link));
    if (ofDay.length === 0) throw new SourceError('wrong_date');

    const { title, link, html } = ofDay.find((entry) => /<h4/i.test(entry.html)) ?? ofDay[0];
    const { copyright, readings } = readEntry(html);
    return dayFrom({ date, lang, title, source: { id: 'usccb-feed', name: 'USCCB', url: link, copyright }, readings });
}

export const usccbFeed = {
    id: 'usccb-feed',
    timeoutMs: 5000,
    // It has about the last 10 days, and none ahead
    supports: ({ date }) => daysFromToday(date) <= 0 && daysFromToday(date) >= -10,
    load: async (input, options) => parseFeed(await (await fetchFrom(FEEDS[input.lang], options)).text(), input),
    validate: validateDay,
};
