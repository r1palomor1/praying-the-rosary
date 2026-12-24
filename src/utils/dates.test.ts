import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getTodaysDevotion } from '../data/devotions';
import { addDays, daysInYear, diffDays, localISODate, parseLocalDate, utcISODate } from './dates';
import { calculateCurrentStreak, calculateLongestStreak, savePrayerCompletion } from './prayerHistory';
import { calculateDayOfYearFromStart, daysBetween } from './progressSettings';
import { calculateSacredCurrentStreak, calculateSacredLongestStreak } from './sacredHistory';
import { calculateMTDBestStreak, calculateStreakUpToDate, getDayOfYear, getDaysInYear } from './yearlyHistory';

/** The days after which the clocks change in the three test zones, plus year and leap-day edges. */
const EDGE_DAYS = [
    '2026-03-07', '2026-03-08', '2026-03-09', // US: spring forward on March 8
    '2026-10-31', '2026-11-01', '2026-11-02', // US: fall back on November 1
    '2026-03-28', '2026-03-29', '2026-03-30', // Europe: spring forward on March 29
    '2026-10-24', '2026-10-25', '2026-10-26', // Europe: fall back on October 25
    '2028-02-28', '2028-02-29', '2028-03-01',
    '2026-12-31', '2027-01-01',
];
/** Local wall-clock times on a day, including the hours the clock changes touch. */
const TIMES = [[0, 1], [0, 30], [1, 30], [12, 0], [18, 0], [23, 30], [23, 59]];

const at = (iso: string, hour: number, minute: number) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, hour, minute);
};

const everyMoment = EDGE_DAYS.flatMap((day) => TIMES.map(([h, m]) => ({ day, h, m })));

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('dates', () => {
    it('gives the day on the person\'s own clock at every moment', () => {
        for (const { day, h, m } of everyMoment) {
            vi.setSystemTime(at(day, h, m));
            expect(localISODate(), `${day} ${h}:${m}`).toBe(day);
        }
    });

    it('11:59 PM and 12:01 AM are two different days', () => {
        expect(localISODate(at('2026-12-23', 23, 59))).toBe('2026-12-23');
        expect(localISODate(at('2026-12-24', 0, 1))).toBe('2026-12-24');
    });

    it('gives the UTC day only when asked', () => {
        expect(utcISODate(new Date('2026-12-23T19:00:00-06:00'))).toBe('2026-12-24');
    });

    it('reads a day as local midnight and writes it back unchanged', () => {
        for (const day of EDGE_DAYS) {
            expect(parseLocalDate(day).getHours()).toBe(0);
            expect(localISODate(parseLocalDate(day))).toBe(day);
        }
    });

    it('adds and counts days across every day of five years', () => {
        let day = '2024-01-01';
        for (let n = 0; n < 1827; n++) {
            const next = addDays(day, 1);
            expect(next > day).toBe(true);
            expect(diffDays(day, next)).toBe(1);
            expect(addDays(next, -1)).toBe(day);
            expect(diffDays('2024-01-01', day)).toBe(n);
            day = next;
        }
        expect(day).toBe('2029-01-01');
        expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(diffDays('2026-12-31', '2026-12-01')).toBe(-30);
    });

    it('knows leap years', () => {
        expect([2024, 2026, 2028, 2100, 2000].map(daysInYear)).toEqual([366, 365, 366, 365, 366]);
        expect(getDaysInYear(2028)).toBe(366);
    });
});

describe('streaks and day counts when the clocks change', () => {
    const pray = (days: string[]) => {
        localStorage.setItem('rosary_prayer_history', JSON.stringify(days.map((date) => ({ date, mysteryType: 'joyful' }))));
        localStorage.setItem('sacred_prayer_history', JSON.stringify(days.map((date) => ({ date }))));
    };

    it('a streak of three days is still three, at any time the next day', () => {
        for (const { day, h, m } of everyMoment) {
            pray([addDays(day, -3), addDays(day, -2), addDays(day, -1)]);
            const now = at(day, h, m);
            vi.setSystemTime(now);
            const when = `${day} ${h}:${m}`;
            expect(calculateCurrentStreak(), when).toBe(3);
            expect(calculateLongestStreak(), when).toBe(3);
            expect(calculateSacredCurrentStreak(), when).toBe(3);
            expect(calculateSacredLongestStreak(), when).toBe(3);
            const daysThisYear = [1, 2, 3].filter((n) => addDays(day, -n).slice(0, 4) === day.slice(0, 4)).length;
            expect(calculateStreakUpToDate(now, 'rosary'), when).toBe(daysThisYear);
        }
    });

    it('the best streak of a month does not break where the clocks change', () => {
        for (const [year, month, length] of [[2026, 2, 31], [2026, 9, 31], [2026, 10, 30], [2028, 1, 29]]) {
            const first = localISODate(new Date(year, month, 1));
            pray(Array.from({ length }, (_, n) => addDays(first, n)));
            expect(calculateMTDBestStreak(year, month, 'rosary')).toBe(length);
        }
    });

    it('counts summer days from a start in winter', () => {
        expect(daysBetween(new Date(2026, 0, 1), new Date(2026, 6, 1))).toBe(182);
        expect(getDayOfYear(new Date(2026, 6, 1))).toBe(182);
        expect(getDayOfYear(at('2026-12-31', 23, 59))).toBe(365);
        vi.setSystemTime(at('2026-07-01', 9, 0));
        expect(calculateDayOfYearFromStart(2026, 6, '2026-01-01', 0)).toBe(182);
    });

    it('the daily devotion changes at midnight, not at 1 AM in summer', () => {
        vi.setSystemTime(at('2026-07-01', 0, 10));
        const justAfterMidnight = getTodaysDevotion().id;
        vi.setSystemTime(at('2026-07-01', 12, 0));
        expect(getTodaysDevotion().id).toBe(justAfterMidnight);
    });

    it('a Rosary finished late in the evening is recorded today', () => {
        vi.setSystemTime(at('2026-12-23', 23, 59));
        savePrayerCompletion('glorious');
        expect(JSON.parse(localStorage.getItem('rosary_prayer_history')!)).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
    });
});
