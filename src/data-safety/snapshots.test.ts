import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';
import {
    findNewestSnapshot,
    listRestorePoints,
    listSnapshots,
    restoreSnapshot,
    scheduleStartupSnapshots,
    snapshotsDueAtStart,
    snapshotsToDelete,
    takeSnapshot,
    takeStartupSnapshots,
    type SnapshotInfo,
    type SnapshotReason,
} from './snapshots';

const version = vi.hoisted(() => ({ hash: 'aaa1111', environment: 'production' }));
vi.mock('../utils/version', () => ({ getVersionInfo: async () => ({ ...version }) }));

const setClock = (year: number, month: number, day: number, hour = 9) =>
    vi.setSystemTime(new Date(year, month - 1, day, hour));

beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.useFakeTimers({ toFake: ['Date'] });
    setClock(2026, 12, 23);
    version.hash = 'aaa1111';
    version.environment = 'production';
});

afterEach(() => {
    vi.useRealTimers();
});

const reasons = async () => (await listSnapshots()).map((s) => s.reason);

describe('taking snapshots', () => {
    it('stores the raw text of every key, known or not', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        await takeSnapshot('manual');
        const saved = await findNewestSnapshot(() => true);
        expect(saved).toMatchObject({ reason: 'manual', appVersion: 'aaa1111', createdAt: Date.now() });
        expect(saved?.entries).toEqual(storageDumps.heavyUser);
    });

    it('keeps text that cannot be parsed exactly as it is', async () => {
        loadIntoStorage(storageDumps.corrupt);
        await takeSnapshot('manual');
        expect((await findNewestSnapshot(() => true))?.entries).toEqual(storageDumps.corrupt);
    });

    it('copies the data at the moment of the call, not when it is written', async () => {
        localStorage.setItem('rosary_start_date', '2025-10-23');
        const saving = takeSnapshot('before-reset');
        localStorage.setItem('rosary_start_date', 'changed');
        await saving;
        expect((await findNewestSnapshot(() => true))?.entries.rosary_start_date).toBe('2025-10-23');
    });
});

describe('snapshots at start-up', () => {
    it('takes one on the first start of each local day', async () => {
        expect(await takeStartupSnapshots()).toEqual(['daily']);
        expect(await takeStartupSnapshots()).toEqual([]);
        setClock(2026, 12, 23, 23);
        expect(await takeStartupSnapshots()).toEqual([]);
        setClock(2026, 12, 24, 0);
        expect(await takeStartupSnapshots()).toEqual(['daily']);
        expect(await reasons()).toEqual(['daily', 'daily']);
    });

    it('takes one when the app version changed, even on the same day', async () => {
        await takeStartupSnapshots();
        version.hash = 'bbb2222';
        expect(await takeStartupSnapshots()).toEqual(['before-update']);
        expect(await takeStartupSnapshots()).toEqual([]);
    });

    it('takes no second one after an update that was started in the app', async () => {
        await takeStartupSnapshots();
        await takeSnapshot('before-update'); // still by the old version, a moment before it is replaced
        version.hash = 'bbb2222';
        expect(await takeStartupSnapshots()).toEqual([]);
        // The next update is another matter.
        setClock(2026, 12, 23, 23);
        version.hash = 'ccc3333';
        expect(await takeStartupSnapshots()).toEqual(['before-update']);
    });

    it('does not mistake an unknown version for an update', async () => {
        await takeStartupSnapshots();
        version.environment = 'development'; // the version file could not be loaded
        setClock(2026, 12, 24);
        expect(await takeStartupSnapshots()).toEqual(['daily']);
        version.environment = 'production';
        expect(await takeStartupSnapshots()).toEqual([]);
        expect(snapshotsDueAtStart([], 'aaa1111', Date.now())).toEqual(['daily']);
    });

    it('two tabs starting together save only one', async () => {
        await Promise.all([takeStartupSnapshots(), takeStartupSnapshots(), takeStartupSnapshots()]);
        expect(await reasons()).toEqual(['daily']);
    });
});

describe('the retention rule', () => {
    /** One daily snapshot on each of the last `days` days up to December 23, 2026. */
    const dailies = (days: number): SnapshotInfo[] =>
        Array.from({ length: days }, (_, i) => ({
            id: i + 1,
            reason: 'daily' as SnapshotReason,
            appVersion: 'aaa1111',
            createdAt: new Date(2026, 11, 23 - (days - 1 - i), 8).getTime(),
        }));
    const kept = (all: SnapshotInfo[]) => {
        const gone = new Set(snapshotsToDelete(all));
        return all.filter((s) => !gone.has(s.id));
    };
    const day = (s: SnapshotInfo) => {
        const d = new Date(s.createdAt);
        return `${d.getMonth() + 1}/${d.getDate()}`;
    };

    it('keeps the latest 7 daily ones and the first of each of the last 6 months', () => {
        expect(kept(dailies(300)).map(day)).toEqual([
            '7/1', '8/1', '9/1', '10/1', '11/1', '12/1',
            '12/17', '12/18', '12/19', '12/20', '12/21', '12/22', '12/23',
        ]);
    });

    it('keeps the latest 3 of each other reason', () => {
        const others: SnapshotReason[] = ['before-update', 'before-import', 'before-reset', 'before-restore', 'manual'];
        const all = dailies(1).concat(
            Array.from({ length: 20 }, (_, i) => ({
                id: 100 + i,
                reason: others[i % others.length],
                appVersion: 'aaa1111',
                createdAt: new Date(2026, 11, 23, 9, i).getTime(),
            })),
        );
        const left = kept(all);
        for (const reason of others) expect(left.filter((s) => s.reason === reason).map((s) => s.id)).toHaveLength(3);
        expect(left.filter((s) => s.id >= 100).map((s) => s.id)).toEqual([105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119]);
    });

    it('deletes nothing until a limit is passed', () => {
        expect(snapshotsToDelete(dailies(7))).toEqual([]);
        expect(snapshotsToDelete([])).toEqual([]);
    });

    it('holds in the real database after 40 days of use', async () => {
        localStorage.setItem('rosary_start_date', '2025-10-23');
        for (let i = 0; i < 40; i++) {
            setClock(2026, 11, 14 + i);
            await takeStartupSnapshots();
        }
        const left = (await listSnapshots()).map((s) => day(s)).reverse();
        expect(left).toEqual(['11/14', '12/1', '12/17', '12/18', '12/19', '12/20', '12/21', '12/22', '12/23']);
    });
});

describe('restoring', () => {
    it('brings back the original text byte for byte', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        localStorage.setItem('rosary_settings', '{ "language":"es",\n\t"note":"ñ 🙏 \\u00e1" }'); // odd spacing must survive
        const original = readAllStorage();
        const id = await takeSnapshot('manual');

        localStorage.setItem('rosary_prayer_history', '[]');
        localStorage.removeItem('sacred_prayer_history');
        localStorage.setItem('rosary_settings', '{"language":"en"}');
        await restoreSnapshot(id);
        expect(readAllStorage()).toEqual(original);
    });

    it('brings everything back into an empty store', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const id = await takeSnapshot('manual');
        Object.keys(storageDumps.heavyUser).forEach((key) => localStorage.removeItem(key));
        await restoreSnapshot(id);
        expect(readAllStorage()).toEqual(storageDumps.heavyUser);
    });

    it('removes known keys that were not in the snapshot, and leaves unknown keys and safety copies', async () => {
        localStorage.setItem('rosary_start_date', '2025-10-23');
        const id = await takeSnapshot('manual');
        const kept = {
            a_key_from_the_future: 'mine',
            rosary_prayer_history__unreadable_1767225600000: '[{"date":"2026-01-0',
            rosary_history_quarantine_v1: '[{"date":"2026-01-02","mysteryType":"sacred"}]',
        };
        loadIntoStorage({ ...kept, bible_start_date: '2026-09-24' });
        await restoreSnapshot(id);
        expect(readAllStorage()).toEqual({ rosary_start_date: '2025-10-23', ...kept });
    });

    it('can itself be undone', async () => {
        localStorage.setItem('rosary_start_date', 'first');
        const id = await takeSnapshot('manual');
        loadIntoStorage({ rosary_start_date: 'second', bible_start_date: '2026-09-24' });
        const second = readAllStorage();
        const undoId = await restoreSnapshot(id);
        expect(localStorage.getItem('rosary_start_date')).toBe('first');
        await restoreSnapshot(undoId);
        expect(readAllStorage()).toEqual(second);
    });

    it('leaves the last three imports and own restore points alone', async () => {
        for (let i = 0; i < 3; i++) await takeSnapshot('before-import');
        for (let i = 0; i < 3; i++) await takeSnapshot('manual');
        const before = await listSnapshots();
        for (let i = 0; i < 4; i++) await restoreSnapshot(before[0].id);
        const after = await listSnapshots();
        expect(after.filter(({ reason }) => reason === 'before-restore')).toHaveLength(3);
        expect(after.filter(({ reason }) => reason !== 'before-restore')).toEqual(before);
    });

    it('never deletes the snapshot being restored, however old', async () => {
        const id = await takeSnapshot('before-import');
        for (let i = 0; i < 2; i++) await takeSnapshot('before-import');
        setClock(2027, 9, 1);
        for (let month = 1; month <= 6; month++) {
            setClock(2027, month, 1);
            await takeSnapshot('manual');
        }
        await restoreSnapshot(id);
        expect((await listSnapshots()).map((s) => s.id)).toContain(id);
    });

    it('changes nothing when storage is too full to finish', async () => {
        localStorage.setItem('rosary_prayer_history', 'x'.repeat(5000));
        const id = await takeSnapshot('manual');
        loadIntoStorage({ rosary_prayer_history: '[]', bible_start_date: '2026-09-24' });
        const before = readAllStorage();
        (localStorage as MemoryStorage).quota = 1000;
        await expect(restoreSnapshot(id)).rejects.toThrow(/quota/i);
        expect(readAllStorage()).toEqual(before);
    });

    it('refuses an id that does not exist and changes nothing', async () => {
        localStorage.setItem('rosary_start_date', '2025-10-23');
        await expect(restoreSnapshot(999)).rejects.toThrow('no snapshot 999');
        expect(readAllStorage()).toEqual({ rosary_start_date: '2025-10-23' });
        expect(await listSnapshots()).toEqual([]);
    });
});

describe('when IndexedDB does not work', () => {
    const broken: [string, unknown][] = [
        ['is missing', undefined],
        ['throws when opened', { open: () => { throw new DOMException('blocked', 'SecurityError'); } }],
        ['fails to open', {
            open: () => {
                const request = { error: new DOMException('denied', 'UnknownError') } as unknown as IDBOpenDBRequest;
                queueMicrotask(() => request.onerror?.call(request, new Event('error')));
                return request;
            },
        }],
    ];

    it.each(broken)('start-up carries on when it %s', async (_how, factory) => {
        const unhandled = vi.fn();
        process.on('unhandledRejection', unhandled);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.stubGlobal('indexedDB', factory);
        vi.stubGlobal('requestIdleCallback', (run: () => void) => run());

        loadIntoStorage(storageDumps.heavyUser);
        expect(() => scheduleStartupSnapshots()).not.toThrow();
        await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('Automatic snapshot skipped:', expect.anything()));

        expect(readAllStorage()).toEqual(storageDumps.heavyUser);
        expect(unhandled).not.toHaveBeenCalled();
        process.off('unhandledRejection', unhandled);
    });

    it.each(broken)('a restore stops before changing anything when it %s', async (_how, factory) => {
        localStorage.setItem('rosary_start_date', '2025-10-23');
        const id = await takeSnapshot('manual');
        localStorage.setItem('rosary_start_date', 'now');
        vi.stubGlobal('indexedDB', factory);
        await expect(restoreSnapshot(id)).rejects.toBeDefined();
        expect(readAllStorage()).toEqual({ rosary_start_date: 'now' });
    });
});

describe('asking the browser to keep the data', () => {
    const start = async (persisted: boolean) => {
        const persist = vi.fn(async () => true);
        vi.stubGlobal('navigator', { storage: { persist, persisted: async () => persisted } });
        vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
        const before = (await listSnapshots()).length;
        scheduleStartupSnapshots();
        await vi.waitFor(async () => expect((await listSnapshots()).length).toBeGreaterThan(before));
        await new Promise((resolve) => setTimeout(resolve, 20));
        return persist;
    };

    it('asks once when the data is not protected yet', async () => {
        expect(await start(false)).toHaveBeenCalledTimes(1);
    });

    it('does not ask again when it is already protected', async () => {
        expect(await start(true)).not.toHaveBeenCalled();
    });
});

describe('the list of restore points', () => {
    it('shows what is in each one, newest first', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        await takeSnapshot('manual');
        localStorage.clear();
        setClock(2026, 12, 24);
        await takeSnapshot('before-import');
        expect(await listRestorePoints()).toMatchObject([
            { reason: 'before-import', counts: { rosary: 0, sacred: 0, bibleDays: 0, reflections: 0 } },
            { reason: 'manual', counts: { rosary: 400, sacred: 120, bibleDays: 90 } },
        ]);
        expect((await listRestorePoints())[0]).not.toHaveProperty('entries');
    });

    it('is empty at first', async () => {
        expect(await listRestorePoints()).toEqual([]);
    });
});
