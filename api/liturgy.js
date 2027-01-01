/**
 * The day of the Church for versions of the app before January 2027: they ask here until they are updated. The app itself
 * reads the same files without this route (src/services/churchCalendar.ts).
 */
import { churchDayOf, SEASON_NAMES } from '../src/utils/churchYear.js';
import { edgeRoute, isoDate, languageOf, ownFile, sendJson } from './_lib/http.js';

export const config = {
    runtime: 'edge',
};

const FIRST_YEAR = 2026;
const LAST_YEAR = 2028;

async function dayOf(date, language, request) {
    const year = Number(date.slice(0, 4));
    if (year < FIRST_YEAR || year > LAST_YEAR) return { title: '', rank: 'weekday', ...churchDayOf(date) };
    return (await ownFile(`/liturgy/v1/${year}.${language}.json`, request))[date.slice(5)];
}

export default edgeRoute({ failure: 'calendar_unavailable' }, async (query, request) => {
    const asked = query.get('date');
    const language = languageOf(query.get('locale'));
    const date = isoDate(asked ?? new Date().toISOString().slice(0, 10));
    const day = await dayOf(date, language, request);
    return sendJson(200, {
        date,
        season: SEASON_NAMES[language][day.season],
        season_week: day.week ?? 0,
        weekday: new Date(date).toLocaleDateString(language, { weekday: 'long', timeZone: 'UTC' }),
        celebrations: [day, ...(day.also ?? [])].map(({ title, colour, rank }, index) => ({ title, colour, rank, rank_num: index + 1 })),
    }, { cache: asked !== null });
});
