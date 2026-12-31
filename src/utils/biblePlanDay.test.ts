import { describe, expect, it } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { PLAN_DAYS, dateOfPlanDay, getPlanDay, isYearRead, missedDaysOf, openDaysOf } from './biblePlanDay';
import { addDays } from './dates';

const TODAY = '2026-12-26';
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const planDay = (daysAgo: number, completedDays: number[]) => getPlanDay({ startDate: addDays(TODAY, -daysAgo), completedDays, today: TODAY });

describe('the day of the Bible plan', () => {
    it('the plan has as many days as is counted on', () => {
        expect(biblePlan).toHaveLength(PLAN_DAYS);
        expect(biblePlan.map(({ day }) => day)).toEqual(upTo(PLAN_DAYS));
    });

    for (const daysAgo of [0, 1, 364, 365, 366, 370, 800]) {
        describe(`started ${daysAgo} days ago`, () => {
            const todays = Math.min(daysAgo + 1, PLAN_DAYS);

            it('nothing read: the first day', () => {
                expect(planDay(daysAgo, [])).toBe(1);
            });

            it('some days read: the first one that is missing', () => {
                expect(planDay(daysAgo, [1])).toBe(daysAgo === 0 ? 1 : 2);
                expect(planDay(daysAgo, [2, 3, 200])).toBe(1);
                if (daysAgo > 300) expect(planDay(daysAgo, upTo(200))).toBe(201);
            });

            it('everything before today read: the day of today', () => {
                expect(planDay(daysAgo, upTo(todays - 1))).toBe(todays);
                expect(planDay(daysAgo, upTo(todays))).toBe(todays);
            });

            it('all 365 days read: the last day', () => {
                expect(planDay(daysAgo, upTo(PLAN_DAYS))).toBe(PLAN_DAYS);
            });
        });
    }

    it('a start in the future: the first day', () => {
        for (const daysAgo of [-1, -30, -400]) {
            expect(planDay(daysAgo, [])).toBe(1);
            expect(planDay(daysAgo, [1, 2])).toBe(1);
        }
        expect(planDay(-30, upTo(PLAN_DAYS))).toBe(PLAN_DAYS);
    });

    it('no start yet, or one that cannot be read: the first day', () => {
        for (const startDate of [null, '', 'yesterday']) expect(getPlanDay({ startDate, completedDays: [], today: TODAY })).toBe(1);
    });

    it('is always a day of the plan', () => {
        for (let daysAgo = -3; daysAgo < 1200; daysAgo += 7) {
            for (const read of [[], [1], upTo(100), upTo(364), upTo(365), [...upTo(365), 366, 0, -4]]) {
                const day = planDay(daysAgo, read);
                expect(day).toBeGreaterThanOrEqual(1);
                expect(day).toBeLessThanOrEqual(PLAN_DAYS);
            }
        }
    });
});

describe('"Go on with today": the days before are open, and not missed', () => {
    // Today is day 20. Days 1 to 6 and 9 were read, and on day 12 the person went on with that day.
    const place = { startDate: addDays(TODAY, -19), completedDays: [...upTo(6), 9], today: TODAY };

    it('without it, the first missed day comes first', () => {
        expect(getPlanDay(place)).toBe(7);
        expect(missedDaysOf(place)).toEqual([7, 8, ...upTo(19).slice(9)]);
        expect(openDaysOf(place)).toEqual(missedDaysOf(place));
    });

    it('asks for the first day since then that was not read', () => {
        expect(getPlanDay({ ...place, fromDay: 12 })).toBe(12);
        expect(missedDaysOf({ ...place, fromDay: 12 })).toEqual([12, 13, 14, 15, 16, 17, 18, 19]);
        expect(openDaysOf({ ...place, fromDay: 12 }), 'nothing is forgotten').toEqual(openDaysOf(place));
        expect(getPlanDay({ ...place, fromDay: 20 })).toBe(20);
        expect(missedDaysOf({ ...place, fromDay: 20 })).toEqual([]);
    });

    it('stays on today when today was read', () => {
        expect(getPlanDay({ ...place, completedDays: [...upTo(6), 20], fromDay: 20 })).toBe(20);
    });

    it('after the last day of the year the open days come back, one after the other', () => {
        const over = { startDate: addDays(TODAY, -400), today: TODAY, fromDay: 12 };
        const later = upTo(PLAN_DAYS).slice(11);
        expect(getPlanDay({ ...over, completedDays: later.slice(0, -1) })).toBe(365);
        expect(getPlanDay({ ...over, completedDays: [1, 2, ...later] })).toBe(3);
        expect(getPlanDay({ ...over, completedDays: upTo(PLAN_DAYS) })).toBe(365);
        expect(missedDaysOf({ ...over, completedDays: [1, 2, ...later] })).toEqual([]);
        expect(openDaysOf({ ...over, completedDays: [1, 2, ...later] })).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    });

    it('is always a day of the plan', () => {
        for (const fromDay of [-3, 0, 1, 21, 365, 900]) {
            const day = getPlanDay({ ...place, fromDay });
            expect(day).toBeGreaterThanOrEqual(1);
            expect(day).toBeLessThanOrEqual(20);
        }
    });

    it('without a start nothing is missed', () => {
        expect(missedDaysOf({ startDate: null, completedDays: [], today: TODAY })).toEqual([]);
        expect(openDaysOf({ startDate: null, completedDays: [], today: TODAY })).toEqual([]);
    });

    it('today is never missed, and after a whole year the last day is', () => {
        expect(missedDaysOf({ startDate: TODAY, completedDays: [], today: TODAY })).toEqual([]);
        expect(missedDaysOf({ startDate: addDays(TODAY, -364), completedDays: upTo(364), today: TODAY })).toEqual([]);
        expect(missedDaysOf({ startDate: addDays(TODAY, -365), completedDays: upTo(364), today: TODAY })).toEqual([365]);
    });
});

describe('the date of a day', () => {
    it('is counted from the start, also over the end of a year and a leap day', () => {
        expect([1, 328, 330, 365].map((day) => dateOfPlanDay('2026-02-01', day, TODAY))).toEqual(['2026-02-01', '2026-12-25', '2026-12-27', '2027-01-31']);
        expect(dateOfPlanDay('2028-02-28', 2, TODAY)).toBe('2028-02-29');
    });

    it('fits the day that the calendar asks for', () => {
        for (let daysAgo = 0; daysAgo < PLAN_DAYS; daysAgo++) expect(dateOfPlanDay(addDays(TODAY, -daysAgo), daysAgo + 1, TODAY)).toBe(TODAY);
    });

    it('without a start, or with one that cannot be read, it is today', () => {
        for (const start of [null, '', 'yesterday']) expect(dateOfPlanDay(start, 1, TODAY)).toBe(TODAY);
    });
});

describe('the whole year', () => {
    it('is read when every day of it is', () => {
        expect(isYearRead(upTo(365))).toBe(true);
        expect(isYearRead([...upTo(365)].reverse())).toBe(true);
        expect(isYearRead(upTo(364))).toBe(false);
        expect(isYearRead([])).toBe(false);
    });

    it('is not read because a day is listed twice, or one that does not exist', () => {
        expect(isYearRead([...upTo(364), 364])).toBe(false);
        expect(isYearRead([...upTo(364), 366])).toBe(false);
    });
});
