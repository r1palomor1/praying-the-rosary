/**
 * Makes public/liturgy/v1/{year}.{en,es}.json: the day of the Church for every day, as the dioceses of the United States
 * keep it.
 *
 *     node scripts/liturgy/generate-calendar.mjs [year...]
 *
 * What to know about it, and how to add a year: scripts/liturgy/README.md
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { UnitedStates_En, UnitedStates_Es } from '@romcal/calendar.united-states';
import { Romcal } from 'romcal';
import { easterOf } from '../../src/utils/churchYear.js';
import { NAMES, OWN_DAYS, plainName } from './names.mjs';

const OUTPUT = new URL('../../public/liturgy/v1/', import.meta.url);
const CALENDARS = { en: UnitedStates_En, es: UnitedStates_Es };
const DAY_MS = 86_400_000;
const plus = (date, days) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (date) => new Date(Date.parse(date)).getUTCDay();

const SEASONS = { ADVENT: 'advent', CHRISTMAS_TIME: 'christmas', ORDINARY_TIME: 'ordinary', LENT: 'lent', PASCHAL_TRIDUUM: 'triduum', EASTER_TIME: 'easter' };
const COLOURS = { WHITE: 'white', GREEN: 'green', PURPLE: 'violet', RED: 'red', ROSE: 'rose' };
const RANKS = { SOLEMNITY: 'solemnity', FEAST: 'feast', SUNDAY: 'sunday', MEMORIAL: 'memorial', OPTIONAL_MEMORIAL: 'optional', WEEKDAY: 'weekday' };
/** Where the rank of the library is another one than a person would look for, or a slip. */
const OWN_RANKS = {
    ash_wednesday: 'day', palm_sunday_of_the_passion_of_the_lord: 'holy-week', thursday_of_the_lords_supper: 'triduum', friday_of_the_passion_of_the_lord: 'triduum', holy_saturday: 'triduum',
    divine_mercy_sunday: 'day', commemoration_of_all_the_faithful_departed: 'day', baptism_of_the_lord: 'feast',
};
/** Everything of the seasons, and not of a saint. */
const PLAIN = /^(ordinary_time|advent|lent|easter_time|christmas_time|christmas_octave)_|_after_(epiphany|ash_wednesday)$|^holy_(monday|tuesday|wednesday)$|^easter_(monday|tuesday|wednesday|thursday|friday|saturday)$/;

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const named = ([title, about], rest) => ({ title, ...(about && { about: capital(about) }), ...rest });

/** `entry` is what the library knows about a day, `season` the one of that day. */
function nameOf(entry, date, { season, week }, language) {
    const own = NAMES[language][entry.id];
    if (own) return own;
    if (!PLAIN.test(entry.id)) return entry.name.split(/, (.*)/);
    return [plainName({
        season, week, weekday: weekdayOf(date), isAfterEpiphany: entry.id.endsWith('_after_epiphany'),
        octaveDay: entry.id.startsWith('christmas_octave_day') && Number(entry.id.match(/\d+/)[0]),
    }, language)];
}

/**
 * When the Immaculate Heart of Mary falls on another memorial, both are free in that year (Notification of the
 * Congregation for Divine Worship, December 8, 1998), and the day is a plain Saturday.
 */
const isHeartWithAnother = ([first, second]) => first.id === 'immaculate_heart_of_mary' && second?.rank === 'MEMORIAL';

const PLAIN_SATURDAY = { id: 'ordinary_time_saturday', rank: 'WEEKDAY', colors: ['GREEN'] };
/** In 2028 the library has the Immaculate Heart, a memorial, in the place of this solemnity. */
const isJohnForgotten = (date, [first]) => date.endsWith('06-24') && first.id === 'immaculate_heart_of_mary';
const JOHN_THE_BAPTIST = { id: 'nativity_of_john_the_baptist', rank: 'SOLEMNITY', colors: ['WHITE'] };

function dayOf(date, all, language) {
    // On Holy Thursday the library has the last morning of Lent first, and then the evening
    const entries = all.filter(({ id }) => id !== 'holy_thursday');
    const season = SEASONS[entries[0].seasons.at(-1)];
    const week = season === 'christmas' || season === 'triduum' ? 0 : entries[0].calendar.weekOfSeason;
    const areFree = isHeartWithAnother(entries);
    const [first, ...others] = areFree ? [PLAIN_SATURDAY, ...entries] : isJohnForgotten(date, entries) ? [JOHN_THE_BAPTIST] : entries;
    // Holy Saturday has the white of its night. A memorial in Lent and in an octave is only remembered, in the colour of the day.
    const colour = COLOURS[first.colors[0]] ?? 'white';
    const colourOf = ({ colors }) => COLOURS[colors[0]] ?? colour;
    const rankOf = ({ id, rank }) => OWN_RANKS[id] ?? (PLAIN.test(id) && rank !== 'SUNDAY' ? 'weekday' : RANKS[rank]);
    const day = named(nameOf(first, date, { season, week }, language), { colour, rank: rankOf(first) });
    const also = others.map((entry) => named(nameOf(entry, date, { season, week }, language), { colour: colourOf(entry), rank: areFree || season === 'lent' ? 'optional' : rankOf(entry) }));

    const monthAndDay = date.slice(5);
    const weekday = weekdayOf(date);
    const own = (id, rest) => named(OWN_DAYS[id][language], rest);
    if (monthAndDay === '07-04' && weekday !== 0) also.push(own('independence', { colour: 'white', rank: 'day' }));
    if (monthAndDay === '10-09' && weekday !== 0) also.push(own('newman', { colour: 'white', rank: 'optional' }));
    if (date === plus(easterOf(Number(date.slice(0, 4))), 39)) also.push(own('ascension', { colour: 'white', rank: 'solemnity' }));
    // The fourth Thursday of November, and January 22, or the day after it when that is a Sunday
    if (weekday === 4 && monthAndDay >= '11-22' && monthAndDay <= '11-28') Object.assign(day, own('thanksgiving', { colour: 'white', rank: 'day' }));
    if (monthAndDay === (weekdayOf(`${date.slice(0, 4)}-01-22`) === 0 ? '01-23' : '01-22')) Object.assign(day, own('unborn', { colour: 'violet', rank: 'weekday' }));

    return { season, ...(week && { week }), ...day, ...(also.length && { also }) };
}

mkdirSync(OUTPUT, { recursive: true });
const asked = process.argv.slice(2).map(Number);
for (const year of asked.length ? asked : [2026, 2027, 2028]) {
    for (const [language, localizedCalendar] of Object.entries(CALENDARS)) {
        const calendar = await new Romcal({ localizedCalendar }).generateCalendar(year);
        const lines = Object.entries(calendar).sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([date, entries]) => `${JSON.stringify(date.slice(5))}:${JSON.stringify(dayOf(date, entries, language))}`);
        writeFileSync(new URL(`${year}.${language}.json`, OUTPUT), `{\n${lines.join(',\n')}\n}\n`);
        console.log(`${year}.${language}: ${lines.length} days`);
    }
}
writeFileSync(new URL('licence.txt', OUTPUT), `The days come from romcal (https://github.com/romcal/romcal), with own names and corrections.\n\n${readFileSync(new URL('../../node_modules/romcal/LICENSE', import.meta.url), 'utf8')}`);
