/** Provider 3: Vatican News. It has the readings and the Gospel but no psalm, so its day is never complete. */
import * as cheerio from 'cheerio';
import { fetchFrom } from '../http.js';
import { dayFrom, linesOf, tidy, tidyCitation, validateDay, withoutLineBreaks } from './schema.js';

const addressOf = ({ date, lang }) =>
    `https://www.vaticannews.va/${lang === 'es' ? 'es/evangelio-de-hoy' : 'en/word-of-the-day'}/${date.replaceAll('-', '/')}.html`;

const loadPage = async (input, options) => (await fetchFrom(addressOf(input), options)).text();

/** What the reflection route sends: the readings with their HTML, and the words of the Popes. */
export function parseVaticanPage(html, lang) {
    const $ = cheerio.load(html);

    const result = {
        readings: [],
        reflection: null
    };

    $('h2').each((i, h2) => {
        const $h2 = $(h2);
        const title = $h2.text().trim();
        // Parsing Logic
        if (title.includes('Reading of the day') || title.includes('Lectura del Día') ||
            title.includes('Gospel of the day') || title.includes('Evangelio del Día') ||
            title.includes('Psalm') || title.includes('Salmo')) {

            let content = '';

            // Case 1: H2 is direct sibling of content (old parser)
            let $startNode = $h2;

            // Case 2: H2 is wrapped in .section__head (Debug log confirms this!)
            if ($h2.parent().hasClass('section__head')) {
                $startNode = $h2.parent(); // Move pointer to parent DIV
            }

            let $current = $startNode.next();

            // Look for content in next siblings
            while ($current.length) {
                // Stop if we hit another header container
                if ($current.is('h2') || $current.find('h2').length > 0 || $current.hasClass('section__head')) {
                    break;
                }

                if ($current.is('p')) {
                    content += $current.html() + '\n\n';
                } else if ($current.hasClass('section__content') || $current.is('div')) {
                    // Content is inside a wrapper
                    const nestedP = $current.find('p');
                    if (nestedP.length) {
                        nestedP.each((j, p) => {
                            content += $(p).html() + '\n\n';
                        });
                    }
                }
                $current = $current.next();
            }

            if (content.trim()) {
                result.readings.push({
                    title: title,
                    text: content.trim()
                });
            }
        }

        // Check for papal reflection
        const titleLower = title.toLowerCase();
        if (titleLower.includes('words of the popes') || 
            titleLower.includes('palabras de los papas') || 
            titleLower.includes('santo padre')) {
            let content = '';

            // Handle nested header
            let $startNode = $h2;
            if ($h2.parent().hasClass('section__head')) {
                $startNode = $h2.parent();
            }

            let $next = $startNode.next();

            while ($next.length) {
                // Stop if hitting another header
                if ($next.is('h2') || $next.find('h2').length > 0 || $next.hasClass('section__head')) break;

                if ($next.is('p')) {
                    const text = $next.text().trim();
                    if (text && text !== '\u00a0') {
                        content += text + '\n\n';
                    }
                } else if ($next.is('div') || $next.hasClass('section__content')) {
                    // Check inside div
                    const nestedP = $next.find('p');
                    if (nestedP.length) {
                        nestedP.each((j, p) => {
                            const text = $(p).text().trim();
                            if (text && text !== '\u00a0') content += text + '\n\n';
                        });
                    }
                }
                $next = $next.next();
            }

            if (content.trim()) {
                result.reflection = {
                    title: lang === 'es' ? 'Las Palabras de los Papas' : 'The Words of the Popes',
                    content: content.trim()
                };
            }
        }
    });

    return result;
}

export const loadVaticanDay = async (input, options) => parseVaticanPage(await loadPage(input, options), input.lang);

/** The lines above a reading: what it is, and where it is from. On Sundays one box holds two readings. */
const INTRODUCTION = /^(a reading from |from the gospel |(primera|segunda) lectura$|lectura del? )/i;
const CITATION = /^(\d )?\p{Lu}[\p{L} ]{2,40}? ?\d+ ?[:,] ?\d[\d\s,.;:a-z–—-]*$/u;
const ONLY_NUMBERS = /^\d+ ?[:,] ?\d[\d\s,.;:a-z–—-]*$/;
const WORDS_BEFORE_THE_BOOK = /^(a reading from the (book of (the )?)?|from the gospel according to |lectura del santo evangelio según san(ta)? |lectura del libro (de los |de las |de la |del |de )|lectura (del |de la |de los |de ))/i;

function citationOf(introduction) {
    const own = introduction.find((line) => CITATION.test(line) && !INTRODUCTION.test(line));
    const words = own ?? introduction.join(' ').replace(/^(primera|segunda) lectura /i, '').replace(WORDS_BEFORE_THE_BOOK, '');
    return tidyCitation(words.charAt(0).toUpperCase() + words.slice(1));
}

function readingsIn(html) {
    // The parser above puts an empty line between two paragraphs
    const $ = cheerio.load(`<main>${html.split('\n\n').map((paragraph) => `<p>${withoutLineBreaks(paragraph)}</p>`).join('')}</main>`);
    const readings = [];
    let isAbove = false;
    for (const line of linesOf($, $('main')).split('\n')) {
        const introduces = INTRODUCTION.test(line) || CITATION.test(line) || (isAbove && ONLY_NUMBERS.test(line));
        if (introduces && !isAbove) readings.push({ introduction: [], lines: [] });
        isAbove = introduces;
        if (introduces) readings.at(-1).introduction.push(line);
        else readings.at(-1)?.lines.push(line);
    }
    return readings.map(({ introduction, lines }) => ({ citation: citationOf(introduction), text: lines.join('\n') }));
}

export function dayFromPage(html, { date, lang }) {
    const inKind = (pattern) => parseVaticanPage(html, lang).readings.filter(({ title }) => pattern.test(title)).flatMap(({ text }) => readingsIn(text));
    const [first, second] = inKind(/reading|lectura/i);
    const [gospel] = inKind(/gospel|evangelio/i);
    const $ = cheerio.load(html);
    return dayFrom({
        date,
        lang,
        title: '',
        source: { id: 'vatican-news', name: 'Vatican News', url: addressOf({ date, lang }), copyright: tidy($('.copyright-text').text()).replaceAll('\n', ' ') },
        readings: [first && { kind: 'first', ...first }, second && { kind: 'second', ...second }, gospel && { kind: 'gospel', ...gospel }].filter(Boolean),
    });
}

export const vaticanNews = {
    id: 'vatican-news',
    timeoutMs: 5000,
    supports: () => true,
    load: async (input, options) => dayFromPage(await loadPage(input, options), input),
    validate: validateDay,
};
