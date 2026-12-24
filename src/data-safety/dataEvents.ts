/**
 * Tells the screens that stored data was changed by something other than
 * themselves, so they read it again. No page reload is needed.
 *
 * The groups are those of the key registry. `progress` means that prayers in
 * progress were cleared or brought back: a prayer being said must stop and
 * start from what is stored now. Ordinary saving is not announced.
 */
import { useSyncExternalStore } from 'react';
import type { KeyGroup } from './keyRegistry';

const versions = new Map<KeyGroup, number>();
const listeners = new Set<() => void>();

function subscribeToAll(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** A number that changes each time one of these groups was changed. */
export function dataVersion(groups: readonly KeyGroup[]): number {
    return groups.reduce((sum, group) => sum + (versions.get(group) ?? 0), 0);
}

/** Call after storage has been changed. */
export function notifyDataChanged(groups: readonly KeyGroup[]): void {
    for (const group of new Set(groups)) versions.set(group, (versions.get(group) ?? 0) + 1);
    [...listeners].forEach((listener) => listener());
}

/** Calls `listener` whenever one of these groups was changed. Returns how to stop. */
export function subscribeToData(groups: readonly KeyGroup[], listener: () => void): () => void {
    let seen = dataVersion(groups);
    return subscribeToAll(() => {
        const version = dataVersion(groups);
        if (version === seen) return;
        seen = version;
        listener();
    });
}

/** Renders the component again whenever one of these groups was changed. */
export function useDataVersion(groups: readonly KeyGroup[]): number {
    return useSyncExternalStore(subscribeToAll, () => dataVersion(groups));
}
