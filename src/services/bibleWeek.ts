/** The readings of the next days are on the device before they are needed, so that they open without internet. */
import { catchUpFrom } from '../bible/catchUpPlace';
import { CATCH_UP_KEY } from '../data-safety/keyRegistry';
import { readJson } from '../data-safety/safeStorage';
import type { Language } from '../types';
import { PLAN_DAYS, getPlanDay, isYearRead } from '../utils/biblePlanDay';
import { citationsOf, currentPlan, dayOfPlan } from '../utils/biblePlans';
import { localISODate } from '../utils/dates';
import { keepBooksOf } from './bibleText';
import { savesData, usesMobileData } from './keptFiles';

const DAYS_AHEAD = 7;

/** Only for someone who reads the Bible in a year, and not with their mobile data. */
export async function keepWeekOfBible(language: Language): Promise<void> {
    if (savesData() || usesMobileData()) return;
    const startDate = localStorage.getItem('bible_start_date');
    const completedDays = readJson<number[]>('bible_completed_days', []);
    const hasBegun = startDate || completedDays.length > 0 || Object.keys(readJson<Record<string, string[]>>('bible_completed_chapters', {})).length > 0;
    if (!hasBegun || isYearRead(completedDays)) return;
    const first = getPlanDay({ startDate, completedDays, today: localISODate(), fromDay: catchUpFrom(localStorage.getItem(CATCH_UP_KEY), startDate) });
    const plan = currentPlan();
    const citations: string[] = [];
    for (let day = first; day <= Math.min(first + DAYS_AHEAD, PLAN_DAYS); day++) citations.push(...citationsOf(dayOfPlan(plan, day)));
    await keepBooksOf(citations, language);
}
