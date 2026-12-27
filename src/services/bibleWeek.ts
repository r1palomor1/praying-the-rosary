/** The readings of the next days are on the device before they are needed, so that they open without internet. */
import biblePlan from '../data/bibleInYearPlan.json';
import { readJson } from '../data-safety/safeStorage';
import type { Language } from '../types';
import { getPlanDay, isYearRead } from '../utils/biblePlanDay';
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
    const first = getPlanDay({ startDate, completedDays, today: localISODate() });
    const citations = biblePlan.slice(first - 1, first + DAYS_AHEAD)
        .flatMap((day) => [day.first_reading, day.second_reading, day.psalm_proverbs]).filter((citation) => citation !== null);
    await keepBooksOf(citations, language);
}
