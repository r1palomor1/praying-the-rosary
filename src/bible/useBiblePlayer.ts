import { useSyncExternalStore } from 'react';
import { getBiblePlayer, subscribeToBible, type BiblePlayerState } from './biblePlayer';

/** What the voice of the Bible does now, on every screen. */
export const useBiblePlayer = (): BiblePlayerState => useSyncExternalStore(subscribeToBible, getBiblePlayer);
