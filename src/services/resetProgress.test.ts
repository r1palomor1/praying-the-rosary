import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToData } from '../data-safety/dataEvents';
import { findNewestSnapshot } from '../data-safety/snapshots';
import { loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import { archivePrayerProgress, loadPrayerProgress, loadProgressArchive, savePrayerProgress } from '../utils/storage';
import { resetInProgressPrayers } from './resetProgress';

const SESSION = '{"date":"2026-12-23","mysterySetType":"glorious","currentMysteryNumber":1,"currentBeadNumber":0,"completed":false,"language":"en"}';
const save = (currentStepIndex: number, mysteryType = 'glorious') => savePrayerProgress({ mysteryType, currentStepIndex, language: 'en' });

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 10) });
    // The snapshot asks for the app version; without the version file it is "unknown".
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    loadIntoStorage(storageDumps.heavyUser);
    save(40);
    save(9, 'sacred_prayers');
    archivePrayerProgress({ mysteryType: 'joyful', currentStepIndex: 7, date: '2026-12-22', savedAt: 1, language: 'en' });
    localStorage.setItem('rosary_session', SESSION);
    localStorage.setItem('continuous_mode_active', 'true');
});
afterEach(() => vi.useRealTimers());

/** Everything except prayers in progress, the archive, the session and continuous mode. */
const untouchable = () =>
    Object.fromEntries(Object.entries(readAllStorage()).filter(([key]) => !/^rosary_prayer_progress|^rosary_session$|^continuous_mode_active$/.test(key)));

describe('resetting prayers in progress', () => {
    it('clears only them: every other key keeps its exact text', () => {
        const before = untouchable();
        expect(Object.keys(before)).toEqual(expect.arrayContaining([
            'rosary_prayer_history', 'sacred_prayer_history', 'rosary_start_date', 'sacred_start_date', 'rosary_last_completed', 'bible_completed_days',
        ]));
        resetInProgressPrayers();
        expect(untouchable()).toEqual(before);
        expect(Object.keys(readAllStorage()).filter((key) => !(key in before))).toEqual(['rosary_prayer_progress_archive_v1']);
        expect(loadProgressArchive().joyful).toMatchObject({ currentStepIndex: 7, hidden: true });
    });

    it('Undo restores every key to its exact text', () => {
        const before = readAllStorage();
        const undo = resetInProgressPrayers();
        expect(readAllStorage()).not.toEqual(before);
        undo();
        expect(readAllStorage()).toEqual(before);
    });

    it('Undo keeps whatever was prayed further since, and brings back the rest', () => {
        const undo = resetInProgressPrayers();
        save(50);
        save(2, 'sacred_prayers');
        archivePrayerProgress({ mysteryType: 'joyful', currentStepIndex: 3, date: '2026-12-23', savedAt: 2, language: 'en' });
        localStorage.setItem('rosary_prayer_history', '[{"date":"2026-12-23","mysteryType":"glorious"}]');
        undo();
        expect(loadPrayerProgress('glorious')).toMatchObject({ currentStepIndex: 50 });
        expect(loadPrayerProgress('sacred_prayers')).toMatchObject({ currentStepIndex: 9 });
        expect(loadProgressArchive().joyful).toMatchObject({ currentStepIndex: 3 });
        expect(localStorage.getItem('rosary_prayer_history')).toBe('[{"date":"2026-12-23","mysteryType":"glorious"}]');
    });

    it('tells the screens after storage has changed, both times', () => {
        const seen: unknown[] = [];
        const stop = subscribeToData(['progress'], () => seen.push(loadPrayerProgress('glorious')?.currentStepIndex));
        const other = vi.fn();
        const stopOther = subscribeToData(['bible'], other);
        resetInProgressPrayers()();
        expect(seen).toEqual([undefined, 40]);
        expect(other).not.toHaveBeenCalled();
        stop();
        stopOther();
        resetInProgressPrayers();
        expect(seen).toHaveLength(2);
    });

    it('saves a snapshot of how it was before', async () => {
        const before = readAllStorage();
        resetInProgressPrayers();
        const snapshot = await vi.waitFor(async () => {
            const found = await findNewestSnapshot(({ reason }) => reason === 'before-reset');
            expect(found).toBeDefined();
            return found!;
        });
        expect(snapshot.entries).toEqual(before);
    });

    it('works, and can be undone, without IndexedDB', () => {
        vi.stubGlobal('indexedDB', undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const before = readAllStorage();
        resetInProgressPrayers()();
        expect(readAllStorage()).toEqual(before);
    });
});
