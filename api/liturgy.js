import { Romcal } from 'romcal';
import { GeneralRoman_En } from '@romcal/calendar.general-roman/esm/en.js';
import { GeneralRoman_Es } from '@romcal/calendar.general-roman/esm/es.js';
import { isoDate as realDate, languageOf, nodeRoute, sendJson } from './_lib/http.js';

export default nodeRoute({ failure: 'calendar_unavailable' }, async (request) => {
    // Parse query parameters
    const dateParam = request.query.date;
    const locale = languageOf(request.query.locale);

    let year, month, day, isoDate;

    if (dateParam) {
        // Parse date string directly to avoid timezone issues
        const parts = realDate(dateParam).split('-');
        year = parseInt(parts[0]);
        month = parts[1]; // Keep as string with zero-padding
        day = parts[2];   // Keep as string with zero-padding
        isoDate = parts.join('-');
    } else {
        // Use current date
        const now = new Date();
        year = now.getFullYear();
        month = String(now.getMonth() + 1).padStart(2, '0');
        day = String(now.getDate()).padStart(2, '0');
        isoDate = `${year}-${month}-${day}`;
    }

    console.log(`[Liturgy API v3] Fetching for ${isoDate}, locale: ${locale}`);

    // Initialize Romcal with the correct localized calendar
    const romcal = new Romcal({
        localizedCalendar: locale === 'es' ? GeneralRoman_Es : GeneralRoman_En,
    });

    // Generate calendar for the year
    const calendarData = await romcal.generateCalendar(year);

    // Get today's liturgical day(s)
    const todaysLiturgicalDays = calendarData[isoDate];

    if (!todaysLiturgicalDays || todaysLiturgicalDays.length === 0) {
        // Fallback if no data found
        return sendJson(200, {
            date: isoDate,
            season: locale === 'es' ? 'Tiempo Ordinario' : 'Ordinary Time',
            season_week: 1,
            weekday: locale === 'es' ? 'Lunes' : 'Monday',
            celebrations: [{
                title: locale === 'es' ? 'Ferial' : 'Ferial',
                colour: 'green',
                rank: 'ferial',
                rank_num: 1
            }]
        });
    }

    // The first item is always the primary celebration (romcal v3 handles priority)
    const primaryDay = todaysLiturgicalDays[0];

    // Map to our interface
    const mappedData = {
        date: isoDate,
        season: primaryDay.seasonNames?.[0] || primaryDay.seasons?.[0] || (locale === 'es' ? 'Tiempo Ordinario' : 'Ordinary Time'),
        season_week: primaryDay.calendar?.weekOfSeason || 1,
        weekday: primaryDay.weekday?.name || (locale === 'es' ? 'Lunes' : 'Monday'),
        celebrations: todaysLiturgicalDays.map(day => ({
            title: day.name || (locale === 'es' ? 'Ferial' : 'Ferial'),
            colour: (day.colorNames?.[0] || day.colors?.[0] || 'green').toLowerCase(),
            rank: day.rank || 'ferial',
            rank_num: day.precedence || 1
        }))
    };

    console.log(`[Liturgy API v3] Returning: ${mappedData.celebrations[0].title} (${mappedData.celebrations[0].colour})`);
    return sendJson(200, mappedData, { cache: Boolean(dateParam) });
});
