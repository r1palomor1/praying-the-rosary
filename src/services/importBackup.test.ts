import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToData } from '../data-safety/dataEvents';
import { SECTIONS, type ImportChoices } from '../data-safety/mergeBackup';
import { listSnapshots } from '../data-safety/snapshots';
import { backups, loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';
import { BackupManager, type BackupData } from '../utils/backupManager';
import { addIntention } from './intentions';
import { copyFromOlderVersion, importBackup, lastImport, undoLastImport } from './importBackup';

vi.mock('../utils/version', () => ({ getVersionInfo: async () => null }));

const merge: ImportChoices = { mode: 'merge', sections: SECTIONS };
const full = backups.full as unknown as BackupData;
const otherStart = backups.otherBibleStart as unknown as BackupData;
const NOTES = ['import_undo_v1', 'SYSTEM_PRE_IMPORT_BACKUP'];
const withoutNotes = () => Object.fromEntries(Object.entries(readAllStorage()).filter(([key]) => !NOTES.includes(key)));

beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('importing', () => {
    it('stops the audio, saves a restore point, stores everything, then tells the screens', async () => {
        const order: string[] = [];
        const stop = [
            subscribeToData(['audio'], () => order.push(`audio, ${localStorage.length} keys`)),
            subscribeToData(['rosary'], () => order.push(`rosary, ${JSON.parse(localStorage.getItem('rosary_prayer_history')!).length} Rosaries`)),
        ];
        const result = await importBackup(full, merge);
        stop.forEach((unsubscribe) => unsubscribe());
        expect(result).toMatchObject({ ok: true, summary: { sections: { rosary: { added: 400 } } } });
        expect(order).toEqual(['audio, 0 keys', 'rosary, 400 Rosaries']);
        expect((await listSnapshots()).map(({ reason }) => reason)).toEqual(['before-import']);
    });

    it('does not send prayers in progress back, which would close the window it was started from', async () => {
        const reset = vi.fn();
        const stop = subscribeToData(['progress'], reset);
        await importBackup(full, merge);
        undoLastImport();
        stop();
        expect(reset).not.toHaveBeenCalled();
    });

    it.each(['merge', 'replace'] as const)('undo after %s brings back the exact old text', async (mode) => {
        for (const device of [storageDumps.heavyUser, storageDumps.corrupt, {}]) {
            localStorage.clear();
            loadIntoStorage(device);
            const before = withoutNotes();
            await importBackup(otherStart, { ...merge, mode, bible: 'backup' });
            expect(withoutNotes()).not.toEqual(before);
            expect(undoLastImport()).toBe(true);
            const left = Object.fromEntries(Object.entries(withoutNotes()).filter(([key]) => !key.includes('__unreadable_') || key in device));
            expect(left).toEqual(before);
            expect(lastImport()).toBeNull();
        }
    });

    it('undo takes out only the intentions that came from the file, and keeps what was written since', async () => {
        const one = (id: string, text: string) => ({ id, text, addedOn: '2026-12-20', state: 'active', changedAt: 1 });
        const texts = () => JSON.parse(localStorage.getItem('rosary_intentions_v1')!).map(({ text }: { text: string }) => text);
        localStorage.setItem('rosary_intentions_v1', JSON.stringify([one('100-a', 'mine')]));
        await importBackup({ ...full, data: { ...full.data, rosary_intentions_v1: [one('200-b', 'from the file')] } }, merge);
        expect(texts()).toEqual(['from the file', 'mine']);
        addIntention('written since');
        undoLastImport();
        expect(texts()).toEqual(['written since', 'mine']);
    });

    it('a screen that fails to refresh does not make it look as if nothing was imported', async () => {
        const stop = subscribeToData(['rosary'], () => { throw new Error('broken screen'); });
        expect((await importBackup(full, merge)).ok).toBe(true);
        expect(undoLastImport()).toBe(true);
        stop();
    });

    it('works without restore points, and can still be undone', async () => {
        vi.stubGlobal('indexedDB', undefined);
        expect((await importBackup(full, merge)).ok).toBe(true);
        expect(undoLastImport()).toBe(true);
        expect(withoutNotes()).toEqual({});
    });

    it('changes nothing at all when storage is full, wherever that happens', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const before = readAllStorage();
        const size = Object.entries(before).reduce((total, [key, value]) => total + key.length + value.length, 0);
        for (const room of [0, 500, 5_000, 20_000]) {
            (localStorage as MemoryStorage).quota = size + room;
            expect(await importBackup(otherStart, { ...merge, bible: 'backup' })).toEqual({ ok: false, reason: 'storage-full' });
            expect(readAllStorage()).toEqual(before);
        }
        (localStorage as MemoryStorage).quota = Number.POSITIVE_INFINITY;
        expect((await importBackup(otherStart, { ...merge, bible: 'backup' })).ok).toBe(true);
    });

    it('refuses when a Bible journey must be chosen and was not', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        expect(await importBackup(otherStart, merge)).toEqual({ ok: false, reason: 'failed' });
        expect(readAllStorage()).toEqual(storageDumps.heavyUser);
    });

    it('a second import that changes nothing keeps the undo of the first', async () => {
        await importBackup(full, merge);
        const first = lastImport();
        await importBackup(full, merge);
        expect(lastImport()).toEqual(first);
    });

    it('leaves the copy that an older version of the app can undo with', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        await importBackup(otherStart, { ...merge, mode: 'replace' });
        const copy = BackupManager.parseBackup(localStorage.getItem('SYSTEM_PRE_IMPORT_BACKUP')!);
        expect(copy.data.rosary_prayer_history).toEqual(JSON.parse(storageDumps.heavyUser.rosary_prayer_history));
        expect(copyFromOlderVersion()).toBeNull();
    });
});

it('a copy left by the older version can be opened, a damaged one is ignored', () => {
    localStorage.setItem('SYSTEM_PRE_IMPORT_BACKUP', JSON.stringify(full));
    expect(copyFromOlderVersion()?.version).toBe('1.0');
    localStorage.setItem('SYSTEM_PRE_IMPORT_BACKUP', '{"version":"1.0"');
    expect(copyFromOlderVersion()).toBeNull();
});
