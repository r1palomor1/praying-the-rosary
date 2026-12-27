import * as cheerio from 'cheerio';
import { edgeRoute, fetchFrom, isoDate, languageOf, sendJson } from './_lib/http.js';

export const config = {
    runtime: 'edge',
};

/** The readings and the words of the Popes for a day (YYYY-MM-DD) from the page of Vatican News. */
export async function loadVaticanDay({ date, lang }, options) {
    const [year, month, day] = date.split('-');

    // Build Vatican News URL
    const baseUrl = lang === 'es'
        ? 'https://www.vaticannews.va/es/evangelio-de-hoy'
        : 'https://www.vaticannews.va/en/word-of-the-day';

    const targetUrl = `${baseUrl}/${year}/${month}/${day}.html`;

    const response = await fetchFrom(targetUrl, options);
    const html = await response.text();
    const $ = cheerio.load(html);

    const result = {
        readings: [],
        reflection: null
    };

    // Debug: Collect all H2s and their context
    const debugStructure = [];

    $('h2').each((i, h2) => {
        const $h2 = $(h2);
        const title = $h2.text().trim();
        debugStructure.push({
            title: title,
            parent: $h2.parent().prop('tagName'),
            nextSibling: $h2.next().prop('tagName'),
            parentClasses: $h2.parent().attr('class'),
            numSiblings: $h2.parent().children().length
        });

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

    // Attach debug info if empty
    if (result.readings.length === 0) {
        result.debug = debugStructure;
    }

    return result;
}

export default edgeRoute({ failure: 'reflection_unavailable' }, async (query) => {
    const day = await loadVaticanDay({ date: isoDate(query.get('date')), lang: languageOf(query.get('lang')) });
    return sendJson(200, day, { cache: day.readings.length > 0 });
});
