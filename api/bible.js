/**
 * The Bible for versions of the app before December 2026: they ask here until they are updated. The app itself reads
 * the same files without this route (src/services/bibleText.ts).
 */
import { paragraphsOf, plainText, titleOf } from '../src/utils/biblePassage.js';
import { parseCitation } from '../src/utils/bibleRefs.js';
import { edgeRoute, languageOf, ownFile, RequestError, sendJson } from './_lib/http.js';

export const config = {
    runtime: 'edge',
};

const EDITION = { en: 'World English Bible (Catholic)', es: 'Santa Biblia libre Latinoamericano' };
/** The longest reading of the plan has far fewer. */
const MOST_CHAPTERS = 20;

export default edgeRoute({ failure: 'bible_unavailable' }, async (query, request) => {
    const citation = query.get('citation');
    const lang = languageOf(query.get('lang'));
    if (!citation || citation.length > 60) throw new RequestError();
    const refs = parseCitation(citation);
    if (refs.length === 0) throw new RequestError(404, 'not_found');
    if (refs.length > MOST_CHAPTERS) throw new RequestError();

    const ids = [...new Set(refs.map(({ book }) => book))];
    const books = new Map(await Promise.all(ids.map(async (id) => [id, await ownFile(`/bible/v1/${lang}/${id}.json`, request)])));
    const chapters = refs.map((ref) => ({ title: titleOf(ref, lang, true), text: plainText(paragraphsOf(books.get(ref.book), ref)) }));
    if (chapters.some(({ text }) => !text)) throw new RequestError(404, 'not_found');

    return sendJson(200, {
        citation,
        text: chapters.map(({ title, text }) => `### ${title}\n\n${text}`).join('\n\n'),
        source: 'eBible.org',
        version: EDITION[lang],
    }, { cache: true });
});
