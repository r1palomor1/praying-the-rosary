/**
 * What someone prays for. It is private: it stays on this device and in the
 * backups that the person saves. It is never logged, never sent to the AI or to
 * anyone else, and never shown on the lock screen.
 */
import { useSyncExternalStore } from 'react';
import { notifyDataChanged, subscribeToData } from '../data-safety/dataEvents';
import { INTENTIONS_KEY } from '../data-safety/keyRegistry';
import { isIntention, type Intention } from '../data-safety/mergeIntentions';
import { readJson, writeJson } from '../data-safety/safeStorage';
import { localISODate } from '../utils/dates';

export type { Intention };

export const LONGEST_INTENTION = 140;

let known: { raw: string | null; list: Intention[] } = { raw: null, list: [] };

/** The newest first. The same list as long as nothing was changed. */
export function loadIntentions(): Intention[] {
    const raw = localStorage.getItem(INTENTIONS_KEY);
    if (raw !== known.raw) known = { raw, list: readJson<unknown[]>(INTENTIONS_KEY, []).filter(isIntention) };
    return known.list;
}

const subscribe = (listener: () => void) => subscribeToData(['rosary'], listener);

/** Also shows what an import, its undo or a restore point has changed. */
export const useIntentions = (): Intention[] => useSyncExternalStore(subscribe, loadIntentions);

/** Returns false when it could not be stored. What this version cannot read is kept as it is. */
function store(change: (all: unknown[]) => unknown[]): boolean {
    const isStored = writeJson(INTENTIONS_KEY, change(readJson<unknown[]>(INTENTIONS_KEY, [])));
    if (isStored) notifyDataChanged(['rosary']);
    return isStored;
}

const has = (id: string) => (item: unknown) => (item as Intention | null)?.id === id;

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, LONGEST_INTENTION).trim();

/** Changes one intention. Returns how to undo that, or null when it could not be stored. */
function change(id: string, how: (intention: Intention) => Intention): (() => void) | null {
    const before = loadIntentions().find(has(id));
    if (!before) return null;
    const put = (one: Intention) => store((all) => all.map((item) => (has(id)(item) ? one : item)));
    return put({ ...how(before), changedAt: Date.now() }) ? () => put({ ...before, changedAt: Date.now() }) : null;
}

export function addIntention(text: string, decade?: number): boolean {
    const now = Date.now();
    const intention: Intention = {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`, text: tidy(text), addedOn: localISODate(), state: 'active', ...(decade && { decade }), changedAt: now,
    };
    return intention.text !== '' && store((all) => [intention, ...all]);
}

export function rewriteIntention(id: string, text: string, decade?: number): boolean {
    if (tidy(text) === '') return false;
    return change(id, (intention) => ({ ...intention, text: tidy(text), decade: decade || undefined })) !== null;
}

/** It moves to the thanksgivings. Returns how to undo that. */
export const markAsAnswered = (id: string) => change(id, (intention) => ({ ...intention, state: 'answered', answeredOn: localISODate() }));

export const prayAgain = (id: string) => change(id, (intention) => ({ ...intention, state: 'active', answeredOn: undefined }));

/** Returns how to undo that, or null when it could not be stored. */
export function removeIntention(id: string): (() => void) | null {
    const all = readJson<unknown[]>(INTENTIONS_KEY, []);
    const place = all.findIndex(has(id));
    if (place < 0 || !store((items) => items.filter((item) => !has(id)(item)))) return null;
    const removed = all[place] as Intention;
    return () => store((items) => (items.some(has(id)) ? items : [...items.slice(0, place), { ...removed, changedAt: Date.now() }, ...items.slice(place)]));
}
