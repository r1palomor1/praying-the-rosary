/** What makes two items of a stored list the same item, for every place that combines lists. */
import type { MergeRule } from './keyRegistry';

type Fields = Record<string, unknown> | null;

export function itemIdentity(item: unknown, rule: MergeRule): string {
    const fields = item as Fields;
    if (rule === 'union-date-mystery') return `${fields?.date}|${fields?.mysteryType}`;
    if (rule === 'union-date') return `${fields?.date}`;
    if (rule === 'union-id') return `${fields?.id}`;
    if (rule === 'union-bible-history') return `${fields?.start_date}|${fields?.completion_date}`;
    if (rule === 'union-journeys') return `${fields?.start_date}`;
    return JSON.stringify(item);
}
