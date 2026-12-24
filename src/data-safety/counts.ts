/** How much is stored, in numbers a person can check: for backup files, restore points and the import screen. */

const ROSARY_MYSTERIES = ['joyful', 'sorrowful', 'glorious', 'luminous'];
const TEMPORARY_FOR = 48 * 60 * 60 * 1000;

/** The numbers in a backup file and beside a restore point. */
export interface DataCounts {
    rosary: number;
    sacred: number;
    bibleDays: number;
    /** Saved reflections and inspirations. */
    reflections: number;
}

export type Fields = Record<string, unknown>;

export const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A calendar day, `YYYY-MM-DD`. */
export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export const isRosaryEntry = (item: unknown): item is Fields =>
    isFields(item) && isDay(item.date) && ROSARY_MYSTERIES.includes(item.mysteryType as string);

/** AI answers that were not saved are kept for 48 hours; the app then deletes them, so they are not counted. */
export function isExpired(item: Fields, now: number): boolean {
    if (!item.isTemporary) return false;
    return now - (Number(item.timestamp) || parseInt(String(item.id)) || 0) >= TEMPORARY_FOR;
}

const list = (raw: string | undefined): unknown[] => {
    try {
        const value: unknown = JSON.parse(raw ?? '[]');
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
};

/** Counts what is in stored text, such as a snapshot or `localStorage` itself. */
export function countData(entries: Record<string, string>, now = Date.now()): DataCounts {
    const saved = [...list(entries.ai_saved_reflections), ...list(entries.sermonAI_saved_sermons)];
    return {
        rosary: list(entries.rosary_prayer_history).filter(isRosaryEntry).length,
        sacred: list(entries.sacred_prayer_history).filter((item) => isFields(item) && isDay(item.date)).length,
        bibleDays: new Set(list(entries.bible_completed_days)).size,
        reflections: saved.filter((item) => isFields(item) && !isExpired(item, now)).length,
    };
}
