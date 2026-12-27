import { edgeRoute, isoDate, languageOf, sendJson } from './_lib/http.js';
import { loadVaticanDay } from './_lib/readings/vatican.js';

export const config = {
    runtime: 'edge',
};

export default edgeRoute({ failure: 'reflection_unavailable' }, async (query) => {
    const day = await loadVaticanDay({ date: isoDate(query.get('date')), lang: languageOf(query.get('lang')) });
    return sendJson(200, day, { cache: day.readings.length > 0 });
});
