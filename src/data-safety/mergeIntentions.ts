/** Someone's own intentions, and how those of two devices are combined. Pure. */
import { isDay, isFields } from './counts';
import type { SectionSummary } from './mergeBackup';

export interface Intention {
    /** Begins with the moment it was added, in milliseconds. */
    id: string;
    text: string;
    /** `YYYY-MM-DD` */
    addedOn: string;
    state: 'active' | 'answered';
    /** Only when it was answered. */
    answeredOn?: string;
    /** 1 to 5, when it is offered for one decade. Otherwise it is for the whole Rosary. */
    decade?: number;
    /** In milliseconds. When two devices have the same intention, the later change counts. */
    changedAt: number;
}

export const isIntention = (item: unknown): item is Intention =>
    isFields(item) && typeof item.id === 'string' && item.id !== '' && typeof item.text === 'string' && item.text.trim() !== ''
    && isDay(item.addedOn) && (item.state === 'active' || item.state === 'answered');

const changedAt = (item: unknown) => (isFields(item) && Number(item.changedAt)) || 0;
const addedAt = (item: unknown) => (isFields(item) && parseInt(String(item.id))) || 0;

/** The order in which they are kept and shown. */
const newestFirst = (a: unknown, b: unknown) => addedAt(b) - addedAt(a);

/** `items` is `device` itself when nothing changes. What this version cannot read on the device stays there. */
export function mergeIntentions(device: unknown[], file: Intention[], mode: 'merge' | 'replace'): { items: unknown[]; counts: SectionSummary } {
    let items = device;
    if (file.length > 0 && mode === 'replace') {
        items = file;
    } else if (file.length > 0) {
        const result = [...device];
        for (const item of file) {
            const same = result.findIndex((other) => isFields(other) && other.id === item.id);
            if (same < 0) result.push(item);
            else if (changedAt(item) > changedAt(result[same])) result[same] = item;
        }
        if (result.length !== device.length || result.some((item, index) => item !== device[index])) items = result.sort(newestFirst);
    }

    const ids = (list: unknown[]) => new Set(list.filter(isIntention).map(({ id }) => id));
    const [before, inFile, after] = [ids(device), ids(file), ids(items)];
    return {
        items,
        counts: {
            device: before.size, file: inFile.size, after: after.size,
            added: [...after].filter((id) => !before.has(id)).length,
            lost: [...before].filter((id) => !after.has(id)).length,
        },
    };
}
