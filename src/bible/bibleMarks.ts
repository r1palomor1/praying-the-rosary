/**
 * What was read in Bible in a Year, as it is stored. The voice goes on when its screen was left, so it writes here and not
 * in a component. Every change is announced with `bible-progress-updated`; `useBibleProgress` shows it.
 */
import { readJson, writeJson } from '../data-safety/safeStorage';
import { chapterId, hasChapter } from '../utils/bibleChapterId';
import { chaptersOf, isWhole, type BibleReading } from '../utils/bibleReadings';

const DAYS_KEY = 'bible_completed_days';
const CHAPTERS_KEY = 'bible_completed_chapters';
const PLACES_KEY = 'bible_chapter_chunk_progress';

const announce = () => window.dispatchEvent(new Event('bible-progress-updated'));

export const readDays = (): number[] => readJson<number[]>(DAYS_KEY, []);
/** By day, the names of the chapters, each in the language in which it was read. */
export const readChapters = (): Record<string, string[]> => readJson<Record<string, string[]> | null>(CHAPTERS_KEY, null) ?? {};
const readPlaces = (): Record<string, number> => readJson<Record<string, number> | null>(PLACES_KEY, null) ?? {};

export function markDay(day: number): void {
    const days = readDays();
    if (days.includes(day)) return;
    writeJson(DAYS_KEY, [...days, day].sort((a, b) => a - b));
    announce();
}

/** Also when the day counts because it was marked as a whole. */
export const isChapterRead = (day: number, title: string): boolean => readDays().includes(day) || hasChapter(readChapters()[day], title);

export function markChapter(day: number, title: string): void {
    const chapters = readChapters();
    if (!hasChapter(chapters[day], title)) writeJson(CHAPTERS_KEY, { ...chapters, [day]: [...(chapters[day] ?? []), title] });
    clearPlace(day, title);
    announce();
}

/** Marks the day when all of it was loaded and read. */
export function completeDayIfRead(day: number, readings: readonly BibleReading[]): void {
    if (!isWhole(readings)) return;
    const read = readChapters()[day];
    if (readings.flatMap(chaptersOf).every(({ title }) => hasChapter(read, title))) markDay(day);
}

/** The last part of a chapter that was heard, or -1. */
export function placeOf(day: number, title: string): number {
    const place = readPlaces()[`${day}_${title}`];
    return typeof place === 'number' ? place : -1;
}

export function savePlace(day: number, title: string, part: number): void {
    writeJson(PLACES_KEY, { ...readPlaces(), [`${day}_${title}`]: part });
    announce();
}

/** Its place in the other language too: a place is only right in its own text, but the chapter is the same. */
function clearPlace(day: number, title: string): void {
    const places = readPlaces();
    const rest = Object.entries(places).filter(([key]) => !(key.startsWith(`${day}_`) && chapterId(key.slice(`${day}_`.length)) === chapterId(title)));
    if (rest.length < Object.keys(places).length) writeJson(PLACES_KEY, Object.fromEntries(rest));
}

/** Something of this day was read, but not all of it. */
export const isDayBegun = (day: number): boolean =>
    !readDays().includes(day) && ((readChapters()[day] ?? []).length > 0 || Object.keys(readPlaces()).some((key) => key.startsWith(`${day}_`)));
