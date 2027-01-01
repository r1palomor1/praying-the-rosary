import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ChurchDay } from '../services/churchCalendar';
import { churchDayOf, easterOf, seasonAfter, seasonAt, seasonsAround } from './churchYear';
import { addDays } from './dates';

const YEARS = [2026, 2027, 2028];
const fileOf = (year: number) => JSON.parse(readFileSync(`public/liturgy/v1/${year}.en.json`, 'utf8')) as Record<string, ChurchDay>;
const daysOf = (year: number) => Object.entries(fileOf(year)).map(([day, entry]) => [`${year}-${day}`, entry] as const);

describe('the seasons of the Church, worked out from Easter', () => {
    it('Easter', () => {
        expect([2024, 2025, 2026, 2027, 2028, 2029, 2038].map(easterOf))
            .toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2029-04-01', '2038-04-25']);
    });

    it.each([
        // Ash Wednesday, Palm Sunday, Easter, Pentecost, Christ the King, First Sunday of Advent, Christmas
        [2026, ['02-18', '03-29', '04-05', '05-24', '11-22', '11-29', '12-25']],
        [2027, ['02-10', '03-21', '03-28', '05-16', '11-21', '11-28', '12-25']],
        [2028, ['03-01', '04-09', '04-16', '06-04', '11-26', '12-03', '12-25']],
    ])('the great days of %i', (year, days) => {
        expect(days.map((day) => Object.values(churchDayOf(`${year}-${day}`)))).toEqual([
            ['lent', 0, 'violet'], ['lent', 6, 'red'], ['easter', 1, 'white'], ['easter', 8, 'red'], ['ordinary', 34, 'white'], ['advent', 1, 'violet'], ['christmas', 0, 'white'],
        ]);
    });

    it('the days at the edges', () => {
        const seasonOf = (day: string) => churchDayOf(day).season;
        expect(['2027-01-10', '2027-01-11', '2027-02-09', '2027-02-10'].map(seasonOf)).toEqual(['christmas', 'ordinary', 'ordinary', 'lent']);
        expect(['2027-03-24', '2027-03-25', '2027-03-27', '2027-03-28'].map(seasonOf)).toEqual(['lent', 'triduum', 'triduum', 'easter']);
        expect(['2027-05-16', '2027-05-17', '2027-11-27', '2027-11-28', '2027-12-24', '2027-12-25'].map(seasonOf)).toEqual(['easter', 'ordinary', 'ordinary', 'advent', 'advent', 'christmas']);
        // In 2029 the Epiphany is on January 7, and the Baptism of the Lord the day after
        expect(['2029-01-08', '2029-01-09', '2029-01-14'].map((day) => Object.values(churchDayOf(day)).slice(0, 2))).toEqual([['christmas', 0], ['ordinary', 1], ['ordinary', 2]]);
    });

    it('only two Sundays of the year are rose', () => {
        for (const year of [...YEARS, 2031]) {
            const days = Array.from({ length: 365 }, (_, index) => addDays(`${year}-01-01`, index)).filter((day) => churchDayOf(day).colour === 'rose');
            expect(days.map((day) => [churchDayOf(day).season, churchDayOf(day).week])).toEqual([['lent', 4], ['advent', 3]]);
        }
    });

    it.each(YEARS)('the same season and week as the calendar file on every day of %i, and the same colour unless a saint has his own', (year) => {
        /** Days of their own that do not hang on Easter or Christmas */
        const own = /Thanksgiving|Unborn|Innocents|All Souls|All Saints|Assumption|Immaculate Conception|Annunciation|Saint|Nativity of Saint|Transfiguration|Holy Cross|Presentation|Lateran|Guadalupe|Visitation|Nativity of the Blessed/;
        let compared = 0;
        for (const [date, day] of daysOf(year)) {
            const { season, week, colour } = churchDayOf(date);
            expect([season, week], date).toEqual([day.season, day.week ?? 0]);
            if (day.rank === 'memorial' || own.test(day.title)) continue;
            expect(colour, `${date}, ${day.title}`).toBe(day.colour);
            compared++;
        }
        expect(compared).toBeGreaterThan(260);
    });
});

describe('the year of the Church that a day belongs to', () => {
    it('has seven parts, each with its dates, in both halves of the winter', () => {
        const year = [
            ['advent', '2026-11-29', '2026-12-24'], ['christmas', '2026-12-25', '2027-01-10'], ['ordinary', '2027-01-11', '2027-02-09'],
            ['lent', '2027-02-10', '2027-03-25'], ['triduum', '2027-03-25', '2027-03-28'], ['easter', '2027-03-28', '2027-05-16'], ['ordinary', '2027-05-17', '2027-11-27'],
        ];
        for (const day of ['2026-11-29', '2026-12-31', '2027-01-01', '2027-07-04', '2027-11-27']) expect(seasonsAround(day).map(({ season, from, to }) => [season, from, to]), day).toEqual(year);
        expect(seasonsAround('2027-11-28')[0]).toMatchObject({ season: 'advent', from: '2027-11-28' });
    });

    it.each([
        ['2027-01-01', 'christmas', '2027-01-10', 'ordinary', '2027-02-09'], ['2027-03-25', 'triduum', '2027-03-28', 'easter', '2027-05-16'],
        ['2027-03-24', 'lent', '2027-03-25', 'triduum', '2027-03-28'], ['2027-03-28', 'easter', '2027-05-16', 'ordinary', '2027-11-27'], ['2027-11-27', 'ordinary', '2027-11-27', 'advent', '2027-12-24'],
    ])('on %s it is %s until %s, and then %s until %s', (day, now, until, next, untilThen) => {
        expect([seasonAt(day), seasonAfter(day)]).toMatchObject([{ season: now, to: until }, { season: next, to: untilThen }]);
    });
});
