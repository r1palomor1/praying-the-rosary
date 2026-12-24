import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import type { MemoryStorage } from '../test/memoryStorage';

const BROKEN = '[{"date":"2026-01-0';
const HISTORY = 'rosary_prayer_history';

/** The helpers remember damaged keys until the app is reopened, so every test "reopens" it. */
async function openApp() {
    vi.resetModules();
    return {
        ...(await import('./safeStorage')),
        ...(await import('./snapshots')),
        ...(await import('../utils/prayerHistory')),
        ...(await import('../utils/sacredHistory')),
        ...(await import('../utils/storage')),
        ...(await import('../utils/savedReflections')),
        ...(await import('../utils/savedInspirations')),
        ...(await import('../utils/progressSettings')),
        ...(await import('../utils/cleanupHistory')),
    };
}

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const copiesOf = (key: string) => Object.entries(readAllStorage()).filter(([name]) => name.startsWith(`${key}__unreadable_`));
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('finishing a prayer when the history is damaged', () => {
    it('keeps the unreadable text and brings the history back from the snapshot', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        await app.takeSnapshot('daily');
        localStorage.setItem(HISTORY, BROKEN);

        app.savePrayerCompletion('joyful');
        // Saved at once, before any snapshot has been loaded.
        expect(stored(HISTORY)).toEqual([{ date: today(), mysteryType: 'joyful' }]);
        expect(copiesOf(HISTORY).map(([, raw]) => raw)).toEqual([BROKEN]);

        await vi.waitFor(() => expect(stored(HISTORY)).toHaveLength(401));
        expect(stored(HISTORY).slice(0, 400)).toEqual(JSON.parse(storageDumps.heavyUser[HISTORY]));
        expect(stored(HISTORY).at(-1)).toEqual({ date: today(), mysteryType: 'joyful' });
        expect(app.isDamaged(HISTORY)).toBe(true);
    });

    it('skips a newer snapshot that holds the damaged text too', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        await app.takeSnapshot('daily');
        localStorage.setItem(HISTORY, BROKEN);
        await app.takeSnapshot('daily');
        app.savePrayerCompletion('joyful');
        await vi.waitFor(() => expect(stored(HISTORY)).toHaveLength(401));
    });

    it('without a snapshot, keeps the unreadable text and the new prayer', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.corrupt);
        app.savePrayerCompletion('glorious');
        await settle();
        expect(stored(HISTORY)).toEqual([{ date: today(), mysteryType: 'glorious' }]);
        expect(copiesOf(HISTORY).map(([, raw]) => raw)).toEqual([BROKEN]);
        for (const [key, raw] of Object.entries(storageDumps.corrupt)) {
            if (key !== HISTORY) expect(localStorage.getItem(key)).toBe(raw);
        }
    });

    it('works the same when IndexedDB is missing', async () => {
        vi.stubGlobal('indexedDB', undefined);
        const app = await openApp();
        loadIntoStorage(storageDumps.corrupt);
        expect(() => app.savePrayerCompletion('glorious')).not.toThrow();
        await settle();
        expect(stored(HISTORY)).toHaveLength(1);
        expect(copiesOf(HISTORY)).toHaveLength(1);
    });

    it('brings the history back even when no prayer is finished', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        await app.takeSnapshot('daily');
        localStorage.setItem(HISTORY, BROKEN);
        expect(app.getPrayerHistory()).toEqual([]);
        await vi.waitFor(() => expect(localStorage.getItem(HISTORY)).toBe(storageDumps.heavyUser[HISTORY]));
    });

    it.each(['{"not":"a list"}', 'null', '"text"'])('treats %s as damaged too', async (raw) => {
        const app = await openApp();
        localStorage.setItem(HISTORY, raw);
        app.savePrayerCompletion('glorious');
        expect(stored(HISTORY)).toHaveLength(1);
        expect(copiesOf(HISTORY).map(([, copy]) => copy)).toEqual([raw]);
    });

    it('keeps one copy only, however often the text is read or the app reopened', async () => {
        localStorage.setItem(HISTORY, BROKEN);
        for (let i = 0; i < 3; i++) {
            const app = await openApp();
            app.getPrayerHistory();
            app.getPrayerStats();
            await settle();
        }
        expect(copiesOf(HISTORY)).toHaveLength(1);
        expect(localStorage.getItem(HISTORY)).toBe(BROKEN);
    });

    it('never overwrites the damaged text when no copy could be made', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, BROKEN);
        (localStorage as MemoryStorage).quota = HISTORY.length + BROKEN.length + 5;
        expect(app.writeJson(HISTORY, [])).toBe(false);
        expect(() => app.savePrayerCompletion('glorious')).not.toThrow();
        expect(readAllStorage()).toEqual({ [HISTORY]: BROKEN });
    });
});

describe('the other saved lists', () => {
    it.each([
        ['sacred_prayer_history', 121, (app: Awaited<ReturnType<typeof openApp>>) => app.saveSacredCompletion()],
        ['ai_saved_reflections', 6, (app: Awaited<ReturnType<typeof openApp>>) =>
            app.saveReflection({ source: 'Rosary', topic: 't', question: 'q', category: 'Prayer', categoryIcon: '🙏', response: 'new', lang: 'en' })],
        ['sermonAI_saved_sermons', 6, (app: Awaited<ReturnType<typeof openApp>>) =>
            app.saveInspiration({ sourceText: 's', sourceType: 'custom', mode: 'standard', duration: 'short', tone: 'pastoral', response: 'new', lang: 'en' })],
    ])('%s is kept and recovered the same way', async (key, expected, save) => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        await app.takeSnapshot('daily');
        localStorage.setItem(key, BROKEN);
        save(app);
        expect(copiesOf(key)).toHaveLength(1);
        await vi.waitFor(() => expect(stored(key)).toHaveLength(expected));
        // Saved AI items stay newest first.
        if (key !== 'sacred_prayer_history') expect(stored(key)[0].response).toBe('new');
    });

    it('settings are not overwritten before a copy is kept', async () => {
        const app = await openApp();
        localStorage.setItem('rosary_settings', '{"language":"es","fontS');
        app.saveSettings(app.getDefaultSettings());
        expect(stored('rosary_settings')).toEqual(app.getDefaultSettings());
        expect(copiesOf('rosary_settings')).toHaveLength(1);
    });

    it('an unfinished prayer from a snapshot is not brought back', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        await app.takeSnapshot('daily');
        localStorage.setItem('rosary_prayer_progress_joyful', '{"myster');
        expect(app.loadPrayerProgress('joyful')).toBeNull();
        await settle();
        expect(localStorage.getItem('rosary_prayer_progress_joyful')).toBe('{"myster');
    });
});

describe('when storage is full', () => {
    it('reports it once, returns false and keeps what was there', async () => {
        const app = await openApp();
        loadIntoStorage({ [HISTORY]: '[{"date":"2026-01-01","mysteryType":"luminous"}]', rosary_start_date: '2026-01-01' });
        const before = readAllStorage();
        (localStorage as MemoryStorage).quota = 0;
        const warning = vi.fn();
        window.addEventListener(app.STORAGE_FULL_EVENT, warning);

        expect(app.writeJson(HISTORY, [])).toBe(false);
        expect(app.writeText('rosary_start_date', '2025-10-23')).toBe(false);
        expect(() => {
            app.savePrayerCompletion('joyful');
            app.saveSacredCompletion();
            app.savePrayerProgress({ mysteryType: 'joyful', currentStepIndex: 4, date: today(), language: 'en' });
            app.saveSettings(app.getDefaultSettings());
            app.setRosaryStartDate('2025-10-23');
            app.saveReflection({ source: 'Rosary', topic: 't', question: 'q', category: 'Prayer', categoryIcon: '🙏', response: 'r', lang: 'en' });
        }).not.toThrow();

        expect(warning).toHaveBeenCalledTimes(1);
        expect(readAllStorage()).toEqual(before);
        window.removeEventListener(app.STORAGE_FULL_EVENT, warning);
    });
});

describe('with healthy data nothing changes', () => {
    it('reading and starting up leave every stored value exactly as it was', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        app.getPrayerStats();
        app.getSacredStats();
        app.loadReflections();
        app.loadSavedInspirations();
        app.loadSession();
        app.loadSettings();
        app.getProgressSettings();
        ['joyful', 'sorrowful', 'glorious', 'luminous', 'sacred_prayers', undefined].forEach((m) => app.loadPrayerProgress(m));
        expect(await app.cleanupPrayerHistory()).toEqual({ removed: 0, remaining: 400 });
        expect(readAllStorage()).toEqual(storageDumps.heavyUser);
        expect(await app.listSnapshots()).toEqual([]);
    });

    it('a finished prayer adds one entry, once', async () => {
        const app = await openApp();
        loadIntoStorage(storageDumps.heavyUser);
        app.savePrayerCompletion('joyful');
        app.savePrayerCompletion('joyful');
        expect(localStorage.getItem(HISTORY)).toBe(
            JSON.stringify([...JSON.parse(storageDumps.heavyUser[HISTORY]), { date: today(), mysteryType: 'joyful' }]),
        );
    });

    it('drops only temporary AI items older than 48 hours, as before', async () => {
        const app = await openApp();
        const item = { source: 'Rosary', topic: 't', question: 'q', category: 'Prayer', categoryIcon: '🙏', response: 'r', lang: 'en', date: '2026-12-01' };
        const list = [
            { ...item, id: '1', isTemporary: true, timestamp: Date.now() - 47 * 3600_000 },
            { ...item, id: '2', isTemporary: true, timestamp: Date.now() - 49 * 3600_000 },
            { ...item, id: '3', isTemporary: false, timestamp: 0 },
        ];
        localStorage.setItem('ai_saved_reflections', JSON.stringify(list));
        expect(app.loadReflections().map((r) => r.id)).toEqual(['1', '3']);
        expect(stored('ai_saved_reflections')).toEqual([list[0], list[2]]);
    });

    it('resetting unfinished prayers never deletes a copy of unreadable data', async () => {
        const app = await openApp();
        const copy = { rosary_prayer_progress_joyful__unreadable_1767225600000: '{"myster' };
        loadIntoStorage({ ...copy, rosary_prayer_progress_joyful: '{}', rosary_prayer_progress: '{}', rosary_start_date: '2025-10-23' });
        app.clearPrayerProgress();
        expect(readAllStorage()).toEqual({ ...copy, rosary_start_date: '2025-10-23' });
    });
});

describe('cleaning up entries that are not Rosaries', () => {
    const good = [{ date: '2026-01-01', mysteryType: 'luminous' }, { date: '2026-01-03', mysteryType: 'joyful' }];
    const wrong = [{ date: '2026-01-02', mysteryType: 'sacred_prayers' }, { date: '2026-01-04' }];
    const mixed = JSON.stringify([good[0], wrong[0], good[1], wrong[1]]);

    it('takes a snapshot, then sets them aside instead of deleting them', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, mixed);
        expect(await app.cleanupPrayerHistory()).toEqual({ removed: 2, remaining: 2 });
        expect(stored(HISTORY)).toEqual(good);
        expect(stored('rosary_history_quarantine_v1')).toEqual(wrong);
        const snapshot = await app.findNewestSnapshot(() => true);
        expect(snapshot).toMatchObject({ reason: 'before-reset', entries: { [HISTORY]: mixed } });
        // A second start finds nothing to do.
        expect(await app.cleanupPrayerHistory()).toEqual({ removed: 0, remaining: 2 });
        expect(await app.listSnapshots()).toHaveLength(1);
    });

    it('running twice at once moves each entry once', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, mixed);
        await Promise.all([app.cleanupPrayerHistory(), app.cleanupPrayerHistory()]);
        expect(stored(HISTORY)).toEqual(good);
        expect(stored('rosary_history_quarantine_v1')).toEqual(wrong);
    });

    it('keeps a prayer finished while the snapshot is being saved', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, mixed);
        const cleaning = app.cleanupPrayerHistory();
        app.savePrayerCompletion('glorious');
        await cleaning;
        expect(stored(HISTORY)).toEqual([...good, { date: today(), mysteryType: 'glorious' }]);
    });

    it('still sets them aside when IndexedDB is missing', async () => {
        vi.stubGlobal('indexedDB', undefined);
        const app = await openApp();
        localStorage.setItem(HISTORY, mixed);
        await app.cleanupPrayerHistory();
        expect(stored(HISTORY)).toEqual(good);
        expect(stored('rosary_history_quarantine_v1')).toEqual(wrong);
    });

    it('leaves the history alone when they cannot be set aside', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, mixed);
        (localStorage as MemoryStorage).quota = HISTORY.length + mixed.length + 10;
        expect(await app.cleanupPrayerHistory()).toEqual({ removed: 0, remaining: 2 });
        expect(readAllStorage()).toEqual({ [HISTORY]: mixed });
    });

    it('does not touch a damaged history', async () => {
        const app = await openApp();
        localStorage.setItem(HISTORY, BROKEN);
        expect(await app.cleanupPrayerHistory()).toEqual({ removed: 0, remaining: 0 });
        expect(localStorage.getItem(HISTORY)).toBe(BROKEN);
    });
});
