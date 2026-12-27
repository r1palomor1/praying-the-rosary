import { describe, expect, it } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { PLAN_DAYS, getPlanDay, isYearRead } from './biblePlanDay';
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
