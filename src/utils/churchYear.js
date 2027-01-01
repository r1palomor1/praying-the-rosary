/**
 * The seasons of the Church, worked out from the date of Easter, as the dioceses of the United States keep them. It knows
 * the season, the week and the colour of any day of any year, and no names: those are in public/liturgy/v1.
 * JavaScript, because the server reads it too (api/liturgy.js). Days are written YYYY-MM-DD.
 */

/** @typedef {'advent' | 'christmas' | 'ordinary' | 'lent' | 'triduum' | 'easter'} Season */
/** @typedef {'white' | 'green' | 'violet' | 'red' | 'rose'} Vestment */
/** @typedef {{ season: Season, from: string, to: string }} SeasonSpan */

/** @type {Readonly<Record<'en' | 'es', Readonly<Record<Season, string>>>>} */
export const SEASON_NAMES = {
    en: { advent: 'Advent', christmas: 'Christmas Time', ordinary: 'Ordinary Time', lent: 'Lent', triduum: 'Paschal Triduum', easter: 'Easter Time' },
    es: { advent: 'Adviento', christmas: 'Tiempo de Navidad', ordinary: 'Tiempo Ordinario', lent: 'Cuaresma', triduum: 'Triduo Pascual', easter: 'Tiempo Pascual' },
};

const MS_PER_DAY = 86_400_000;
/** @param {string} day @param {number} n */
const plus = (day, n) => new Date(Date.parse(day) + n * MS_PER_DAY).toISOString().slice(0, 10);
/** @param {string} a @param {string} b */
const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / MS_PER_DAY);
/** 0 is Sunday. @param {string} day */
const weekdayOf = (day) => new Date(Date.parse(day)).getUTCDay();
/** @param {string} day */
const sundayBefore = (day) => plus(day, -weekdayOf(day));
/** The first Sunday on or after a day. @param {string} day */
const sundayFrom = (day) => plus(day, (7 - weekdayOf(day)) % 7);

/** The rule of Meeus, Jones and Butcher. @param {number} year */
export function easterOf(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
    const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const days = h + l - 7 * m + 114;
    return `${year}-${String(Math.floor(days / 31)).padStart(2, '0')}-${String((days % 31) + 1).padStart(2, '0')}`;
}

/** The days on which everything hangs, for the year of the Church that ends in `year`. @param {number} year */
function daysOfChurchYear(year) {
    const epiphany = sundayFrom(`${year}-01-02`);
    return {
        // The fourth Sunday before Christmas
        advent: sundayFrom(`${year - 1}-11-27`),
        // The Sunday after the Epiphany. When the Epiphany is on January 7 or 8, the day after it.
        baptism: epiphany >= `${year}-01-07` ? plus(epiphany, 1) : plus(epiphany, 7),
        easter: easterOf(year),
        nextAdvent: sundayFrom(`${year}-11-27`),
    };
}

/** The year of the Church begins with Advent. @param {string} date */
function churchYearOf(date) {
    const year = Number(date.slice(0, 4));
    return date >= sundayFrom(`${year}-11-27`) ? year + 1 : year;
}

/**
 * The year of the Church that a day belongs to, in its seven parts. Ordinary Time comes twice. Lent ends on the evening
 * of Holy Thursday, where the Triduum begins, and Easter Sunday belongs to the Triduum and to Easter.
 * @param {string} date
 * @returns {SeasonSpan[]}
 */
export function seasonsAround(date) {
    const year = churchYearOf(date);
    const { advent, baptism, easter, nextAdvent } = daysOfChurchYear(year);
    return [
        { season: 'advent', from: advent, to: `${year - 1}-12-24` },
        { season: 'christmas', from: `${year - 1}-12-25`, to: baptism },
        { season: 'ordinary', from: plus(baptism, 1), to: plus(easter, -47) },
        { season: 'lent', from: plus(easter, -46), to: plus(easter, -3) },
        { season: 'triduum', from: plus(easter, -3), to: easter },
        { season: 'easter', from: easter, to: plus(easter, 49) },
        { season: 'ordinary', from: plus(easter, 50), to: plus(nextAdvent, -1) },
    ];
}

/** The season of a day, with its dates. On a day that two seasons share, the later one. @param {string} date */
export const seasonAt = (date) => /** @type {SeasonSpan} */ (seasonsAround(date).reverse().find(({ from, to }) => date >= from && date <= to));

/** The one after it. @param {string} date */
export const seasonAfter = (date) => {
    const { to } = seasonAt(date);
    return /** @type {SeasonSpan} */ (seasonsAround(date).find((part) => part.to > to) ?? seasonsAround(plus(to, 1))[0]);
};

/** @type {Record<Season, Vestment>} */
const COLOUR_OF_SEASON = { advent: 'violet', christmas: 'white', ordinary: 'green', lent: 'violet', triduum: 'white', easter: 'white' };
/** Days that hang on Easter and have another colour than their season. @type {Record<number, Vestment>} */
const COLOUR_FROM_EASTER = { [-21]: 'rose', [-7]: 'red', [-2]: 'red', 49: 'red', 56: 'white', 63: 'white', 68: 'white' };

/**
 * `week` is 0 where the Church does not count: at Christmas, in the Triduum, and on the days after Ash Wednesday.
 * @param {string} date
 * @returns {{ season: Season, week: number, colour: Vestment }}
 */
export function churchDayOf(date) {
    const { baptism, easter, nextAdvent, advent } = daysOfChurchYear(churchYearOf(date));
    const { season } = seasonAt(date);
    const fromEaster = between(easter, date);
    const weeksSince = (/** @type {string} */ sunday) => Math.floor(between(sunday, date) / 7) + 1;
    const week = season === 'advent' ? weeksSince(advent)
        : season === 'lent' ? Math.max(0, weeksSince(plus(easter, -42)))
        : season === 'easter' ? weeksSince(easter)
        : season !== 'ordinary' ? 0
        // Before Lent they are counted from the Baptism of the Lord, and after Pentecost back from the last one, the 34th
        : fromEaster < 0 ? weeksSince(sundayBefore(baptism))
        : 34 - between(sundayBefore(date), plus(nextAdvent, -7)) / 7;
    const isRose = season === 'advent' && date === plus(advent, 14);
    const isKing = date === plus(nextAdvent, -7);
    return { season, week, colour: isRose ? 'rose' : isKing ? 'white' : COLOUR_FROM_EASTER[fromEaster] ?? COLOUR_OF_SEASON[season] };
}
