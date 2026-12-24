/**
 * Tells the screens that stored data was changed by something other than
 * themselves, so they read it again. No page reload is needed.
 *
 * The groups are those of the key registry. `progress` means that prayers in
 * progress were cleared or brought back: a prayer being said must stop and
 * start from what is stored now. Ordinary saving is not announced.
 *
 * `audio` is not stored data: it means that whatever is playing must stop,
 * because the data it would write to is about to change.
 */
import { useSyncExternalStore } from 'react';
import type { KeyGroup } from './keyRegistry';

export type DataTopic = KeyGroup | 'audio';

const versions = new Map<DataTopic, number>();
const listeners = new Set<() => void>();

function subscribeToAll(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** A number that changes each time one of these groups was changed. */
export function dataVersion(groups: readonly DataTopic[]): number {
    return groups.reduce((sum, group) => sum + (versions.get(group) ?? 0), 0);
}

/** Call after storage has been changed. Never throws: one screen that fails does not keep the news from the others. */
export function notifyDataChanged(groups: readonly DataTopic[]): void {
    for (const group of new Set(groups)) versions.set(group, (versions.get(group) ?? 0) + 1);
    for (const listener of [...listeners]) {
        try {
            listener();
        } catch (error) {
            console.error('A screen could not be refreshed:', error);
        }
    }
}

/** Calls `listener` whenever one of these groups was changed. Returns how to stop. */
export function subscribeToData(groups: readonly DataTopic[], listener: () => void): () => void {
    let seen = dataVersion(groups);
    return subscribeToAll(() => {
        const version = dataVersion(groups);
        if (version === seen) return;
        seen = version;
        listener();
    });
}

/** Renders the component again whenever one of these groups was changed. */
export function useDataVersion(groups: readonly DataTopic[]): number {
    return useSyncExternalStore(subscribeToAll, () => dataVersion(groups));
}
