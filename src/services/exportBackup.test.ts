import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadIntoStorage, storageDumps } from '../test/fixtures';
import { BackupManager } from '../utils/backupManager';
import { canShareBackup, exportBackup, saveBackupFile } from './exportBackup';

const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Test Phone) Chrome/160.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/160.0.0.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15';

const share = vi.fn<(data: { files: File[] }) => Promise<void>>();
const device = (userAgent: string, more: object = {}) =>
    vi.stubGlobal('navigator', { userAgent, maxTouchPoints: 0, share, canShare: () => true, ...more });
const exportedAt = () => localStorage.getItem('backup_last_exported_at');
let download: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    share.mockReset().mockResolvedValue();
    download = vi.spyOn(BackupManager, 'downloadBackup').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    loadIntoStorage(storageDumps.heavyUser);
});

describe('export', () => {
    it('on a phone, opens the share sheet with a file that import can read', async () => {
        device(ANDROID);
        expect(await exportBackup()).toBe('shared');
        const [file] = share.mock.calls[0][0].files;
        expect(file.name).toMatch(/^holy_rosary_backup_\d{4}-\d{2}-\d{2}\.txt$/);
        expect(file.type).toBe('text/plain');
        const backup = await BackupManager.parseBackupFile(file);
        expect(backup.counts).toMatchObject({ rosary: 400, sacred: 120, bibleDays: 90 });
        expect(await BackupManager.isIntact(backup)).toBe(true);
        expect(download).not.toHaveBeenCalled();
        expect(exportedAt()).toBeTruthy();
    });

    it('closing the share sheet is not an export', async () => {
        device(ANDROID);
        share.mockRejectedValue(new DOMException('closed', 'AbortError'));
        expect(await exportBackup()).toBe('cancelled');
        expect(exportedAt()).toBeNull();
        expect(download).not.toHaveBeenCalled();
    });

    it('downloads the file when sharing does not work', async () => {
        device(ANDROID);
        share.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
        expect(await exportBackup()).toBe('saved');
        expect(download).toHaveBeenCalledTimes(1);
        expect(exportedAt()).toBeTruthy();
    });

    it('on a computer, downloads the file, although the computer could share', async () => {
        device(WINDOWS);
        expect(await exportBackup()).toBe('saved');
        expect(share).not.toHaveBeenCalled();
        expect(exportedAt()).toBeTruthy();
    });

    it('a failed download is not remembered as an export', async () => {
        device(WINDOWS);
        download.mockImplementation(() => { throw new Error('no'); });
        expect(await saveBackupFile()).toBe('failed');
        expect(exportedAt()).toBeNull();
    });
});

it.each([
    ['an Android phone', ANDROID, {}, true],
    ['an iPad, which says it is a Mac', MAC, { maxTouchPoints: 5 }, true],
    ['a Mac', MAC, {}, false],
    ['a Windows computer with a touch screen', WINDOWS, { maxTouchPoints: 10 }, false],
    ['a phone that cannot share', ANDROID, { share: undefined, canShare: undefined }, false],
    ['a phone that cannot share files', ANDROID, { canShare: () => false }, false],
])('sharing on %s', (_device, userAgent, more, expected) => {
    device(userAgent, more);
    expect(canShareBackup()).toBe(expected);
});
