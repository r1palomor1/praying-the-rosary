import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSaved, saveCopy } from './savedDays';

const DAY_MS = 86_400_000;
const NOW = new Date(2027, 0, 12, 7, 42).getTime();

beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('copies of the texts on the device', () => {
    it('gives back what was saved, and when', async () => {
        await saveCopy('readings', '2027-01-12', 'en', { a: 1 });
        expect(await getSaved('readings', '2027-01-12', 'en')).toEqual({ value: { a: 1 }, savedAt: NOW });
    });

    it('keeps days, languages and kinds apart', async () => {
        await saveCopy('readings', '2027-01-12', 'en', 'one');
        const others: Parameters<typeof getSaved>[] = [['readings', '2027-01-13', 'en'], ['readings', '2027-01-12', 'es'], ['reflection', '2027-01-12', 'en']];
        for (const asked of others) expect(await getSaved(...asked)).toBeNull();
    });

    it('keeps nothing longer than 14 days', async () => {
        await saveCopy('readings', '2027-01-12', 'en', 'old');
        vi.mocked(Date.now).mockReturnValue(NOW + 14 * DAY_MS - 1);
        expect(await getSaved('readings', '2027-01-12', 'en')).not.toBeNull();
        vi.mocked(Date.now).mockReturnValue(NOW + 14 * DAY_MS + 1);
        expect(await getSaved('readings', '2027-01-12', 'en'), 'it is not shown any more').toBeNull();
        await saveCopy('readings', '2027-01-26', 'en', 'new');
        vi.mocked(Date.now).mockReturnValue(NOW);
        expect(await getSaved('readings', '2027-01-12', 'en'), 'and it is removed').toBeNull();
    });

    it('never fails, also where nothing can be saved', async () => {
        vi.stubGlobal('indexedDB', undefined);
        await saveCopy('readings', '2027-01-12', 'en', 'one');
        expect(await getSaved('readings', '2027-01-12', 'en')).toBeNull();
        vi.unstubAllGlobals();
    });
});
