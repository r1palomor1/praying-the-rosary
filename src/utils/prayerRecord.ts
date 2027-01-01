/**
 * The numbers of the Rosary and of Sacred Prayers, for the Progress page, the window of Sacred Prayers and the end of the
 * Rosary. They are only read from what is stored: nothing is saved here.
 */
import type { MysterySetType } from '../types';
import { addDays, diffDays } from './dates';
import { mysteryOfDay } from './mysteryOfDay';
import { getPrayerHistory } from './prayerHistory';
import { getRosaryStartDate, getSacredStartDate } from './progressSettings';
import { getSacredPrayerHistory } from './sacredHistory';

/** Faithful days looks at so many days: three decades. */
export const FAITHFUL_WINDOW = 30;

export interface PrayerRecord {
    /** One for each finished prayer, oldest first. Two on a day are there twice. */
    dates: readonly string[];
    days: ReadonlySet<string>;
    /** From when the goal counts, as chosen in Settings. */
    startDate: string | null;
}

const MYSTERIES: readonly MysterySetType[] = ['joyful', 'luminous', 'sorrowful', 'glorious'];

const rosaries = () => getPrayerHistory().filter((one) => MYSTERIES.includes(one?.mysteryType));

export function readRecord(prayer: 'rosary' | 'sacred'): PrayerRecord {
    const isRosary = prayer === 'rosary';
    const dates = (isRosary ? rosaries() : getSacredPrayerHistory()).map(({ date }) => date).sort();
    return { dates, days: new Set(dates), startDate: isRosary ? getRosaryStartDate() : getSacredStartDate() };
}

/** What was prayed on each day. When it was more than one Rosary, the mysteries that belong to the day, or else the first. */
export function mysteryByDay(): Map<string, MysterySetType> {
    const found = new Map<string, MysterySetType>();
    for (const { date, mysteryType } of rosaries()) {
        if (!found.has(date) || mysteryType === mysteryOfDay(date)) found.set(date, mysteryType);
    }
    return found;
}

/** So many days up to today, the oldest first. */
export const lastDays = (today: string, count: number): string[] => Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));

/** On how many of the last 30 days it was prayed. A new year or a missed day does not begin it again. */
export const faithfulDays = ({ days }: PrayerRecord, today: string): number => lastDays(today, FAITHFUL_WINDOW).filter((day) => days.has(day)).length;

/** Days in a row up to this one. While this one is not prayed yet, up to the day before. */
export function runUntil({ days }: PrayerRecord, day: string): number {
    let next = days.has(day) ? day : addDays(day, -1);
    let count = 0;
    for (; days.has(next); next = addDays(next, -1)) count++;
    return count;
}

export interface UnbrokenRun {
    days: number;
    /** Its first day. */
    since: string;
}

/**
 * Days in a row, while no day is missed. After a missed day there is none until the last 30 days are full again: then all
 * Rosaries are shown instead, so that nobody sees a small number that begins again. Never both numbers side by side.
 */
export function unbrokenRun(record: PrayerRecord, today: string): UnbrokenRun | null {
    const count = runUntil(record, today);
    const until = record.days.has(today) ? today : addDays(today, -1);
    const missedNothing = count === [...record.days].filter((day) => day <= today).length;
    return count >= FAITHFUL_WINDOW || (missedNothing && count > 1) ? { days: count, since: addDays(until, 1 - count) } : null;
}

/** The most days in a row between two days. */
export function longestRun({ days }: PrayerRecord, from: string, to: string): number {
    let longest = 0;
    let count = 0;
    let before = '';
    for (const day of [...days].sort()) {
        if (day < from || day > to) continue;
        count = before && diffDays(before, day) === 1 ? count + 1 : 1;
        longest = Math.max(longest, count);
        before = day;
    }
    return longest;
}

const countBetween = ({ dates }: PrayerRecord, from: string, to: string) => dates.filter((date) => date >= from && date <= to).length;

/** The same day a year before. February 29 becomes February 28. */
export const yearBefore = (day: string) => `${String(Number(day.slice(0, 4)) - 1).padStart(4, '0')}${day.slice(4) === '-02-29' ? '-02-28' : day.slice(4)}`;

export interface PeriodNumbers {
    /** How many were prayed, up to today. */
    total: number;
    /** So many days from the start date to the end. 0 when the start is later. */
    goal: number;
    /** The days that count for the goal. Two Rosaries on a day are one day. */
    goalDays: number;
    percent: number;
    /** After today. */
    daysLeft: number;
    /** How many there were in the same time of last year. */
    before: number;
}

/** From the first to the last day of a month or a year, as it stands today. */
export function periodNumbers(record: PrayerRecord, first: string, last: string, today: string): PeriodNumbers {
    const until = today < last ? today : last;
    const start = record.startDate && record.startDate > first ? record.startDate : first;
    const goal = Math.max(0, diffDays(start, last) + 1);
    const goalDays = [...record.days].filter((day) => day >= start && day <= until).length;
    return {
        total: countBetween(record, first, until),
        goal,
        goalDays,
        percent: goal > 0 ? Math.round((goalDays / goal) * 100) : 0,
        daysLeft: Math.max(0, diffDays(today < first ? addDays(first, -1) : until, last)),
        before: countBetween(record, yearBefore(first), yearBefore(last)),
    };
}

/** The last day of a month, written `YYYY-MM`. */
export const lastDayOf = (month: string): string => addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1);

/** So many months later, or earlier when it is negative. */
export function addMonths(month: string, count: number): string {
    const [year, number] = month.split('-').map(Number);
    const all = year * 12 + number - 1 + count;
    return `${String(Math.floor(all / 12)).padStart(4, '0')}-${String((all % 12) + 1).padStart(2, '0')}`;
}

/** `month` is `YYYY-MM`. */
export function monthNumbers(record: PrayerRecord, month: string, today: string): PeriodNumbers {
    const monthBefore = yearBefore(month);
    return { ...periodNumbers(record, `${month}-01`, lastDayOf(month), today), before: countBetween(record, `${monthBefore}-01`, lastDayOf(monthBefore)) };
}

export interface YearNumbers extends PeriodNumbers {
    longest: number;
    /** How many there were last year up to the same day. */
    beforeUntilNow: number;
    /** Nothing was prayed before this year. */
    isFirst: boolean;
}

export function yearNumbers(record: PrayerRecord, year: number, today: string): YearNumbers {
    const [first, last] = [`${year}-01-01`, `${year}-12-31`];
    const until = today < last ? today : last;
    return {
        ...periodNumbers(record, first, last, today),
        longest: longestRun(record, first, until),
        beforeUntilNow: countBetween(record, yearBefore(first), yearBefore(until)),
        isFirst: !record.dates.some((date) => date < first),
    };
}
