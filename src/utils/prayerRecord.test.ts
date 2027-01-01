import { beforeEach, describe, expect, it } from 'vitest';
import { storageDumps, loadIntoStorage } from '../test/fixtures';
import { addDays } from './dates';
import { faithfulDays, lastDays, unbrokenRun, longestRun, mysteryByDay, periodNumbers, readRecord, runUntil, yearNumbers, monthNumbers } from './prayerRecord';

const TODAY = '2026-12-23';
const days = (from: string, count: number, without: string[] = []) =>
    Array.from({ length: count }, (_, n) => addDays(from, n)).filter((day) => !without.includes(day));
const prayed = (dates: string[], startDate?: string) => {
    localStorage.setItem('rosary_prayer_history', JSON.stringify(dates.map((date) => ({ date, mysteryType: 'joyful' }))));
    localStorage.setItem('sacred_prayer_history', JSON.stringify(dates.map((date) => ({ date }))));
    if (startDate) localStorage.setItem('rosary_start_date', startDate);
    return readRecord('rosary');
};

describe('days in a row', () => {
    it('go over New Year and over the first of a month', () => {
        const record = prayed(days('2026-10-04', 89 + 1));
        expect(runUntil(record, '2026-12-31')).toBe(89);
        expect(runUntil(record, '2027-01-01')).toBe(90);
        expect(runUntil(record, '2027-01-02'), 'today can still be prayed').toBe(90);
        expect(runUntil(record, '2027-01-03')).toBe(0);
    });

    it('do not break where the clocks change, or on a leap day', () => {
        for (const [from, count] of [['2026-03-01', 31], ['2026-10-01', 61], ['2028-02-01', 29]] as const) {
            const record = prayed(days(from, count));
            expect(runUntil(record, addDays(from, count - 1))).toBe(count);
            expect(longestRun(record, from, addDays(from, count - 1))).toBe(count);
        }
    });

    it('the longest run of a year begins with that year', () => {
        const record = prayed(days('2025-12-20', 30, ['2026-01-11']));
        expect(longestRun(record, '2026-01-01', '2026-12-31')).toBe(10);
        expect(longestRun(record, '2027-01-01', '2027-12-31')).toBe(0);
    });

    it('are the same for Sacred Prayers', () => {
        prayed(days('2026-12-20', 4));
        expect(runUntil(readRecord('sacred'), TODAY)).toBe(4);
    });
});

describe('the one number that is shown: days in a row, or else all Rosaries', () => {
    it('two Rosaries on a day are one day, and today can still be prayed', () => {
        const record = prayed([...days('2026-10-04', 90), '2026-12-17']);
        expect(unbrokenRun(record, '2027-01-01')).toEqual({ days: 90, since: '2026-10-04' });
        expect(unbrokenRun(record, '2027-01-02')).toEqual({ days: 90, since: '2026-10-04' });
        expect(unbrokenRun(record, '2027-01-03')).toBeNull();
    });

    it('after a missed day no small number begins again, until 30 days are full', () => {
        const record = prayed(days('2026-10-01', 90, ['2026-11-20']));
        expect(unbrokenRun(record, '2026-11-21')).toBeNull();
        expect(unbrokenRun(record, '2026-12-19')).toBeNull();
        expect(unbrokenRun(record, '2026-12-20')).toEqual({ days: 30, since: '2026-11-21' });
    });

    it('who has just begun and missed nothing sees the days from the second on', () => {
        expect(unbrokenRun(prayed(days(TODAY, 1)), TODAY)).toBeNull();
        expect(unbrokenRun(prayed(days('2026-12-20', 4)), TODAY)).toEqual({ days: 4, since: '2026-12-20' });
        localStorage.clear();
        expect(unbrokenRun(readRecord('rosary'), TODAY)).toBeNull();
    });
});

describe('Faithful days', () => {
    it('counts days and not Rosaries, over New Year', () => {
        const record = prayed([...days('2026-12-01', 32, ['2026-12-10', '2026-12-25']), '2026-12-31', '2026-12-31']);
        expect(lastDays('2027-01-01', 30)).toHaveLength(30);
        expect(lastDays('2027-01-01', 30)[0]).toBe('2026-12-03');
        expect(faithfulDays(record, '2027-01-01')).toBe(28);
    });

    it('is 0 without a history, and a day in the future does not count', () => {
        expect(faithfulDays(readRecord('rosary'), TODAY)).toBe(0);
        expect(faithfulDays(prayed(['2026-12-24']), TODAY)).toBe(0);
    });
});

describe('the numbers of a year', () => {
    it('January 1: the days that are left, and not the goal without the total', () => {
        const record = prayed(days('2025-12-06', 392), '2026-01-01');
        expect(record.dates.at(-1)).toBe('2027-01-01');
        expect(yearNumbers(record, 2027, '2027-01-01')).toEqual({ total: 1, goal: 365, goalDays: 1, percent: 0, daysLeft: 364, longest: 1, before: 365, beforeUntilNow: 1, isFirst: false });
    });

    it('a finished year has no days left, and keeps its numbers', () => {
        const record = prayed(days('2025-12-06', 391, ['2026-07-09']), '2026-01-01');
        expect(yearNumbers(record, 2026, '2026-12-31')).toMatchObject({ total: 364, goal: 365, percent: 100, daysLeft: 0, before: 26 });
        expect(yearNumbers(record, 2026, '2027-03-01')).toMatchObject({ total: 364, daysLeft: 0, longest: 189 });
    });

    it('a leap year has 366 days, and February 29 is compared with February 28', () => {
        const record = prayed(days('2027-02-01', 500));
        expect(yearNumbers(record, 2028, '2028-02-29')).toMatchObject({ goal: 366, daysLeft: 306, total: 60, beforeUntilNow: 28 });
    });

    it('a start in the middle of the year counts from there', () => {
        const record = prayed(['2026-06-30', ...days('2026-07-01', 92)], '2026-07-01');
        expect(yearNumbers(record, 2026, '2026-09-30')).toMatchObject({ total: 93, goal: 184, goalDays: 92, percent: 50, daysLeft: 92 });
    });

    it('two Rosaries on a day are two Rosaries, but one day of the goal', () => {
        const record = prayed(['2026-12-22', '2026-12-22', TODAY]);
        expect(yearNumbers(record, 2026, TODAY)).toMatchObject({ total: 3, goalDays: 2 });
        expect(yearNumbers(record, 2026, TODAY).percent).toBeLessThanOrEqual(100);
    });

    it('the first year says so, also with an empty history', () => {
        expect(yearNumbers(prayed([TODAY]), 2026, TODAY)).toMatchObject({ isFirst: true, before: 0, beforeUntilNow: 0 });
        expect(yearNumbers(prayed([]), 2026, TODAY)).toMatchObject({ isFirst: true, total: 0, percent: 0, longest: 0, daysLeft: 8 });
        expect(yearNumbers(prayed(['2025-12-06', TODAY]), 2026, TODAY).isFirst).toBe(false);
    });

    it('a start after the year gives no goal', () => {
        expect(yearNumbers(prayed(['2025-12-06'], '2026-01-01'), 2025, TODAY)).toMatchObject({ goal: 0, percent: 0, total: 1 });
    });
});

describe('the numbers of a month', () => {
    it('follow the month that is shown, and compare it with the same month of last year', () => {
        const record = prayed([...days('2025-03-01', 5), ...days('2026-03-01', 31), ...days('2026-12-01', 23)]);
        expect(monthNumbers(record, '2026-03', TODAY)).toMatchObject({ total: 31, goal: 31, percent: 100, daysLeft: 0, before: 5 });
        expect(monthNumbers(record, '2026-12', TODAY)).toMatchObject({ total: 23, goal: 31, percent: 74, daysLeft: 8, before: 0 });
        expect(monthNumbers(record, '2026-02', TODAY)).toMatchObject({ total: 0, goal: 28 });
    });

    it('February after a leap year is compared with all 29 days', () => {
        expect(monthNumbers(prayed(days('2028-02-01', 29)), '2029-02', '2029-02-28')).toMatchObject({ before: 29, goal: 28 });
    });

    it('a period that has not begun has all its days left', () => {
        expect(periodNumbers(prayed([]), '2027-01-01', '2027-01-31', TODAY)).toMatchObject({ daysLeft: 31, total: 0 });
    });
});

describe('what is stored', () => {
    it('matches a count by hand of the history of someone who prays much', () => {
        loadIntoStorage(storageDumps.heavyUser);
        const history: { date: string }[] = JSON.parse(storageDumps.heavyUser.rosary_prayer_history);
        const window = lastDays(TODAY, 30);
        const record = readRecord('rosary');
        expect(faithfulDays(record, TODAY)).toBe(new Set(history.filter(({ date }) => window.includes(date)).map(({ date }) => date)).size);
        expect(yearNumbers(record, 2026, TODAY).total).toBe(history.filter(({ date }) => date >= '2026-01-01' && date <= TODAY).length);
        expect(monthNumbers(record, '2026-12', TODAY).total).toBe(history.filter(({ date }) => date.startsWith('2026-12')).length);
    });

    it('reading the numbers changes nothing', () => {
        loadIntoStorage(storageDumps.heavyUser);
        const before = { ...localStorage };
        yearNumbers(readRecord('rosary'), 2026, TODAY);
        mysteryByDay();
        expect({ ...localStorage }).toEqual(before);
    });

    it('a day has the mysteries that belong to it, when they were prayed', () => {
        localStorage.setItem('rosary_prayer_history', JSON.stringify([
            { date: '2026-12-22', mysteryType: 'joyful' }, { date: '2026-12-22', mysteryType: 'sorrowful' },
            { date: TODAY, mysteryType: 'luminous' }, { date: '2026-12-21', mysteryType: 'sacred_prayers' },
        ]));
        expect([...mysteryByDay()]).toEqual([['2026-12-22', 'sorrowful'], [TODAY, 'luminous']]);
        expect(readRecord('rosary').dates).toHaveLength(3);
    });
});

beforeEach(() => localStorage.clear());
