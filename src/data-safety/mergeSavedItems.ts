/** Combines saved reflections or inspirations of two devices. Pure. */
import { isExpired, isFields, type Fields } from './counts';
import type { SectionSummary } from './mergeBackup';

const sameText = (a: Fields, b: Fields) => a.response === b.response && a.question === b.question && a.sourceText === b.sourceText;

/** An item that got a new id during an earlier import still belongs to its first id: `123-2` to `123`. */
const firstId = (item: Fields) => String(item.id).replace(/-\d+$/, '');

/** Ids are the moment an item was made, so this is newest first, the order the app keeps. */
const newestFirst = (a: unknown, b: unknown) => createdAt(b) - createdAt(a);
const createdAt = (item: unknown) => (isFields(item) ? parseInt(String(item.id)) || Number(item.timestamp) || 0 : 0);

const isSame = (a: Fields, b: Fields) => firstId(a) === firstId(b) && sameText(a, b);

/** The device's fields win, but an item saved or starred on either side stays so. */
function combine(device: Fields, file: Fields): Fields {
    const both: Fields = { ...file, ...device };
    if (device.isTemporary && !file.isTemporary) both.isTemporary = false;
    if (file.isFavorite && !device.isFavorite) both.isFavorite = true;
    const changed = Object.keys(both).some((field) => JSON.stringify(both[field]) !== JSON.stringify(device[field]));
    return changed ? both : device;
}

/** `file` holds only items that can be used. `items` is `device` itself when nothing changes. */
export function mergeSavedItems(device: unknown[], file: Fields[], mode: 'merge' | 'replace', now: number): { items: unknown[]; counts: SectionSummary } {
    const usable = (items: unknown[]) => items.filter((item): item is Fields => isFields(item) && !isExpired(item, now));
    const notIn = (items: Fields[], others: Fields[]) => items.filter((item) => !others.some((other) => isSame(item, other))).length;

    let items = device;
    if (file.length > 0 && mode === 'replace') {
        items = file;
    } else if (file.length > 0) {
        const result = [...device];
        for (const item of file) {
            const same = result.findIndex((other) => isFields(other) && isSame(other, item));
            if (same >= 0) {
                result[same] = combine(result[same] as Fields, item);
                continue;
            }
            // Same id but another text: both are kept, and this one gets an id of its own.
            const taken = new Set(result.filter(isFields).map((other) => String(other.id)));
            let id = String(item.id);
            for (let n = 2; taken.has(id); n++) id = `${firstId(item)}-${n}`;
            result.push(id === String(item.id) ? item : { ...item, id });
        }
        const changed = result.length !== device.length || result.some((item, index) => item !== device[index]);
        if (changed) items = result.sort(newestFirst);
    }

    const before = usable(device);
    const after = usable(items);
    return {
        items,
        counts: { device: before.length, file: file.length, after: after.length, added: notIn(after, before), lost: notIn(before, after) },
    };
}
