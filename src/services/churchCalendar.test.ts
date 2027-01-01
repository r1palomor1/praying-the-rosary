import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '../types';
import { daysInYear } from '../utils/dates';
import type { ChurchDay } from './churchCalendar';

const YEARS = [2026, 2027, 2028];
const LANGUAGES: Language[] = ['en', 'es'];
type YearFile = Record<string, ChurchDay>;
const fileOf = (year: number | string, language: Language) => JSON.parse(readFileSync(`public/liturgy/v1/${year}.${language}.json`, 'utf8')) as YearFile;
const at = (date: string, language: Language) => fileOf(date.slice(0, 4), language)[date.slice(5)];

describe('the calendar files', () => {
    it('there are three years in both languages, with the licence', async () => {
        const { FIRST_YEAR, LAST_YEAR } = await import('./churchCalendar');
        expect([FIRST_YEAR, LAST_YEAR]).toEqual([2026, 2028]);
        expect(readdirSync('public/liturgy/v1').sort()).toEqual([...YEARS.flatMap((year) => LANGUAGES.map((language) => `${year}.${language}.json`)), 'licence.txt'].sort());
    });

    it.each(YEARS)('%i: every day, with a name that fits on Home, and the same day in both languages', (year) => {
        const [en, es] = LANGUAGES.map((language) => fileOf(year, language));
        expect(Object.keys(en)).toHaveLength(daysInYear(year));
        expect(Object.keys(es)).toEqual(Object.keys(en));
        for (const day of Object.keys(en)) {
            const facts = ({ season, week, colour, rank, also = [] }: ChurchDay) => [season, week, colour, rank, also.map(({ colour, rank }) => [colour, rank])];
            expect(facts(es[day]), day).toEqual(facts(en[day]));
            for (const { title, about = '', also = [] } of [en[day], es[day]]) {
                for (const name of [title, ...also.map((other) => other.title)]) {
                    expect(name.length, `${year}-${day} ${name}`).toBeLessThanOrEqual(66);
                    expect(name, day).toMatch(/^\p{Lu}[^$()]*\p{L}$/u);
                }
                expect(about, day).not.toMatch(/\$|undefined/);
            }
            expect(JSON.stringify(es[day]), day).not.toMatch(/Saint|Blessed|Virgin |Priest|Bishop|Martyr|Week|Day|Sunday| of | the /);
            expect(JSON.stringify(en[day]).replace('San ', ''), day).not.toMatch(/Santo|Domingo|semana|obispo|mártir/);
        }
    });

    /** As the Diocese of Sacramento published it on February 12, 2026. */
    it.each(Object.entries({
        '01-01': ['Mary, Mother of God', 'solemnity'], '01-03': ['The Epiphany of the Lord', 'solemnity'], '01-10': ['The Baptism of the Lord', 'feast'],
        '01-24': ['Third Sunday in Ordinary Time', 'sunday'], '01-25': ['The Conversion of Saint Paul', 'feast'], '02-02': ['The Presentation of the Lord', 'feast'],
        '02-10': ['Ash Wednesday', 'day'], '03-19': ['Saint Joseph', 'solemnity'], '03-21': ['Palm Sunday', 'holy-week'], '03-25': ['Holy Thursday', 'triduum'],
        '03-26': ['Good Friday', 'triduum'], '03-27': ['Holy Saturday', 'triduum'], '03-28': ['Easter Sunday', 'solemnity'], '04-04': ['Divine Mercy Sunday', 'day'],
        '04-05': ['The Annunciation of the Lord', 'solemnity'], '05-03': ['Saints Philip and James', 'feast'], '05-09': ['The Ascension of the Lord', 'solemnity'],
        '05-14': ['Saint Matthias', 'feast'], '05-16': ['Pentecost Sunday', 'solemnity'], '05-23': ['The Most Holy Trinity', 'solemnity'],
        '05-30': ['The Most Holy Body and Blood of Christ', 'solemnity'], '05-31': ['The Visitation of the Blessed Virgin Mary', 'feast'],
        '06-04': ['The Most Sacred Heart of Jesus', 'solemnity'], '06-24': ['The Nativity of Saint John the Baptist', 'solemnity'], '06-29': ['Saints Peter and Paul', 'solemnity'],
        '07-03': ['Saint Thomas', 'feast'], '07-22': ['Saint Mary Magdalene', 'feast'], '08-06': ['The Transfiguration of the Lord', 'feast'], '08-10': ['Saint Lawrence', 'feast'],
        '08-15': ['The Assumption of the Blessed Virgin Mary', 'solemnity'], '08-24': ['Saint Bartholomew', 'feast'], '09-08': ['The Nativity of the Blessed Virgin Mary', 'feast'],
        '09-14': ['The Exaltation of the Holy Cross', 'feast'], '09-21': ['Saint Matthew', 'feast'], '09-29': ['Saints Michael, Gabriel and Raphael', 'feast'],
        '10-18': ['Saint Luke', 'feast'], '10-28': ['Saints Simon and Jude', 'feast'], '11-01': ['All Saints', 'solemnity'], '11-02': ['All Souls’ Day', 'day'],
        '11-09': ['The Dedication of the Lateran Basilica', 'feast'], '11-21': ['Our Lord Jesus Christ, King of the Universe', 'solemnity'], '11-25': ['Thanksgiving Day', 'day'],
    }))('2027-%s is %s', (day, [title, rank]) => {
        expect(fileOf(2027, 'en')[day]).toMatchObject({ title, rank });
    });

    it('no other day of 2027 is a feast, but those of the saints at Christmas and of the other apostles', () => {
        const feasts = Object.values(fileOf(2027, 'en')).filter(({ rank }) => rank === 'feast' || rank === 'solemnity').map(({ title }) => title);
        expect(feasts).toHaveLength(40);
    });

    it.each([
        ['2026-01-04', 'La Epifanía del Señor', 'white'], ['2026-02-18', 'Miércoles de Ceniza', 'violet'], ['2026-03-29', 'Domingo de Ramos', 'red'], ['2026-04-02', 'Jueves Santo', 'white'],
        ['2026-04-05', 'Domingo de Pascua', 'white'], ['2026-05-24', 'Pentecostés', 'red'], ['2026-11-22', 'Jesucristo, Rey del Universo', 'white'], ['2026-11-29', 'Primer domingo de Adviento', 'violet'],
        ['2026-12-25', 'La Natividad del Señor', 'white'],
        ['2027-01-01', 'Santa María, Madre de Dios', 'white'], ['2027-01-11', 'Lunes de la primera semana del Tiempo Ordinario', 'green'], ['2027-01-28', 'Santo Tomás de Aquino', 'white'],
        ['2027-02-10', 'Miércoles de Ceniza', 'violet'], ['2027-03-07', 'Cuarto domingo de Cuaresma', 'rose'], ['2027-03-21', 'Domingo de Ramos', 'red'], ['2027-03-26', 'Viernes Santo', 'red'],
        ['2027-03-27', 'Sábado Santo', 'white'], ['2027-03-28', 'Domingo de Pascua', 'white'], ['2027-05-16', 'Pentecostés', 'red'], ['2027-10-07', 'Nuestra Señora del Rosario', 'white'],
        ['2027-11-02', 'Todos los Fieles Difuntos', 'violet'], ['2027-11-21', 'Jesucristo, Rey del Universo', 'white'], ['2027-11-28', 'Primer domingo de Adviento', 'violet'], ['2027-12-12', 'Tercer domingo de Adviento', 'rose'],
        ['2028-03-01', 'Miércoles de Ceniza', 'violet'], ['2028-04-09', 'Domingo de Ramos', 'red'], ['2028-04-16', 'Domingo de Pascua', 'white'], ['2028-06-04', 'Pentecostés', 'red'],
        ['2028-11-26', 'Jesucristo, Rey del Universo', 'white'], ['2028-12-03', 'Primer domingo de Adviento', 'violet'], ['2028-12-12', 'Nuestra Señora de Guadalupe', 'white'], ['2028-12-25', 'La Natividad del Señor', 'white'],
    ])('%s is %s', (date, title, colour) => expect(at(date, 'es')).toMatchObject({ title, colour }));

    it('the days of the United States, and a saint who came into the calendar in 2026', () => {
        expect(at('2027-01-04', 'en')).toMatchObject({ title: 'Saint Elizabeth Ann Seton', rank: 'memorial' });
        expect(at('2027-01-04', 'es')).toMatchObject({ title: 'Santa Isabel Ana Seton', about: 'Religiosa' });
        expect(at('2027-01-22', 'en')).toMatchObject({ title: 'Day of Prayer for the Legal Protection of Unborn Children', colour: 'violet' });
        expect(at('2027-10-09', 'en').also).toContainEqual({ title: 'Saint John Henry Newman', about: 'Priest and Doctor of the Church', colour: 'white', rank: 'optional' });
        expect(at('2028-07-04', 'es').also).toContainEqual({ title: 'Día de la Independencia', colour: 'white', rank: 'day' });
        expect(at('2027-07-04', 'es').also).toBeUndefined();
        expect(at('2027-05-06', 'en')).toMatchObject({ title: 'Thursday of the Sixth Week of Easter', also: [{ title: 'The Ascension of the Lord, in some dioceses' }] });
    });

    it('the Immaculate Heart of Mary and another memorial on one day are both free', () => {
        for (const [date, name, title] of [['2026-06-13', 'Saint Anthony of Padua', 'Saturday of the Tenth Week in Ordinary Time'], ['2027-06-05', 'Saint Boniface', 'Saturday of the Ninth Week in Ordinary Time']]) {
            expect(at(date, 'en')).toMatchObject({ title, colour: 'green', rank: 'weekday', also: [{ title: 'The Immaculate Heart of Mary', rank: 'optional' }, { title: name, rank: 'optional' }] });
        }
        expect(at('2028-06-24', 'en').title).toBe('The Nativity of Saint John the Baptist');
    });

    it('a saint in Lent is only remembered, in violet', () => {
        expect(at('2026-02-23', 'en')).toMatchObject({ title: 'Monday of the First Week of Lent', colour: 'violet', also: [{ title: 'Saint Polycarp', colour: 'violet' }] });
    });
});

describe('the day in the app', () => {
    const load = async () => { vi.resetModules(); return import('./churchCalendar'); };
    beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
    const serve = () => {
        const fetch = vi.fn(async (path: string) => (existsSync(`public${path}`) ? new Response(readFileSync(`public${path}`, 'utf8')) : new Response('<html>', { status: 404 })));
        vi.stubGlobal('fetch', fetch);
        return fetch;
    };

    it('asks for one small file of the app, once, and then knows every day of it at once', async () => {
        const fetch = serve();
        const { churchDay, knownChurchDay } = await load();
        expect(knownChurchDay('2027-01-01', 'es')).toEqual({ season: 'christmas', colour: 'white', rank: 'weekday', title: '' });
        const [day] = await Promise.all([churchDay('2027-01-01', 'es'), churchDay('2027-01-03', 'es')]);
        expect(day.title).toBe('Santa María, Madre de Dios');
        expect(knownChurchDay('2027-10-07', 'es').title).toBe('Nuestra Señora del Rosario');
        expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/liturgy/v1/2027.es.json']);
    });

    it.each([
        ['there is no file for the year', () => serve()],
        ['nothing can be loaded', () => vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))],
        ['something else comes', () => vi.stubGlobal('fetch', async () => new Response('<html>'))],
    ])('%s: the season, the week and the colour, and no name', async (_, stub) => {
        stub();
        const { churchDay } = await load();
        expect(await churchDay('2030-03-06', 'en')).toEqual({ season: 'lent', colour: 'violet', rank: 'weekday', title: '' });
        expect(await churchDay('2031-06-20', 'en')).toMatchObject({ season: 'ordinary', week: 11, colour: 'white', title: '' });
    });

    it('after a failure it asks again', async () => {
        vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
        const { churchDay } = await load();
        expect((await churchDay('2027-01-01', 'en')).title).toBe('');
        serve();
        expect((await churchDay('2027-01-01', 'en')).title).toBe('Mary, Mother of God');
    });
});
