import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadIntoStorage, readAllStorage, storageDumps } from '../test/fixtures';
import { BackupManager as OldBackupManager } from '../test/legacy/backupManager-34c862c';
import { BackupFileError, BackupManager, toStoredText } from './backupManager';

const fileOf = (content: unknown, name = 'backup.json') =>
    new File([typeof content === 'string' ? content : JSON.stringify(content)], name);

const exportNow = async () => JSON.parse(await BackupManager.exportData());

/** Part D2 of the plan: "Yes" and "add", written out here so a mistake in the registry cannot hide itself. */
const KEYS_IN_THE_PLAN = [
    'rosary_prayer_history', 'rosary_start_date', 'rosary_last_completed', 'rosary_settings', 'rosary_language',
    'announce_fruit_in_decades', 'rosary_highlight_preference', 'rosary_reminder_enabled',
    'sacred_prayer_history', 'sacred_start_date', 'sacred_last_completed',
    'bible_start_date', 'bible_completed_days', 'bible_completed_chapters', 'bible_completion_history',
    'bible_backup_days', 'bible_backup_chapters', 'bible_backup_start_date', 'bible_backup_timestamp',
    'dailyReadings_completed_2026-12-17', 'dailyReadings_completed_2026-12-18', 'dailyReadings_completed_2026-12-20',
    'dailyReadings_completed_2026-12-22', 'dailyReadings_history',
    'ai_saved_reflections', 'sermonAI_saved_sermons', 'rosary_ai_settings', 'sermonAI_inputMode', 'sermonAI_selectedReadingIdx',
    'sermonAI_selectedStarterId', 'sermonAI_customText', 'sermonAI_sermonMode', 'sermonAI_sermonLength', 'sermonAI_sermonTone',
];

describe('export', () => {
    it('holds every key marked "Yes" or "add" in the plan, and nothing else', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const backup = await exportNow();
        expect(Object.keys(backup.data).sort()).toEqual([...KEYS_IN_THE_PLAN].sort());
        expect(backup.unreadable).toBeUndefined();
    });

    it('changes nothing on the device', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        await BackupManager.exportData();
        expect(readAllStorage()).toEqual(storageDumps.heavyUser);
    });

    it('gives back exactly the text that was stored', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const { data } = await exportNow();
        for (const [key, value] of Object.entries(data)) expect(toStoredText(value), key).toBe(storageDumps.heavyUser[key]);
    });

    it('is version 2.0, with counts and a checksum of the data', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const backup = await exportNow();
        expect(backup.version).toBe('2.0');
        expect(backup.counts).toEqual({ rosary: 400, sacred: 120, bibleDays: 90, reflections: 10 });
        expect(backup.checksum).toBe(createHash('sha256').update(JSON.stringify(backup.data)).digest('hex'));
        expect(await BackupManager.isIntact(backup)).toBe(true);
        backup.data.rosary_prayer_history.pop();
        expect(await BackupManager.isIntact(backup)).toBe(false);
    });

    it('keeps text that cannot be read, instead of skipping it', async () => {
        loadIntoStorage(storageDumps.corrupt);
        const backup = await exportNow();
        expect(backup.unreadable).toEqual({ rosary_prayer_history: storageDumps.corrupt.rosary_prayer_history });
        expect(backup.data).not.toHaveProperty('rosary_prayer_history');
    });

    it('treats what a person typed as text, also when it begins with a bracket', async () => {
        localStorage.setItem('sermonAI_customText', '[My note] about {hope}');
        const backup = await exportNow();
        expect(backup.data.sermonAI_customText).toBe('[My note] about {hope}');
        expect(backup.unreadable).toBeUndefined();
    });
});

describe('the app of commit 34c862c and a new file', () => {
    it('accepts it, and finds every value it knows in the same shape as in its own export', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const oldFile = JSON.parse(await OldBackupManager.exportData());
        const newFile = await OldBackupManager.parseBackupFile(fileOf(await BackupManager.exportData()));
        for (const [key, value] of Object.entries(oldFile.data)) expect(newFile.data[key], key).toEqual(value);
        expect(newFile).toMatchObject({ timestamp: expect.any(String), deviceInfo: navigator.userAgent });
    });

    it('stores the same text from a new file as from its own', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const newFile = await OldBackupManager.parseBackupFile(fileOf(await BackupManager.exportData()));
        localStorage.clear();
        OldBackupManager.applyDataToStorage(newFile.data);
        for (const [key, raw] of Object.entries(readAllStorage())) expect(raw, key).toBe(storageDumps.heavyUser[key]);
    });

    it('keeps its own settings from a file that also has the new ones', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const settings = JSON.parse(storageDumps.heavyUser.rosary_settings);
        const added = { announcement: 'full', prayerVoice: 'phone', keepScreenOn: false, voiceNames: { en: { leader: 'Samantha' } }, readingVoices: { es: 'male' }, beadVibration: true, meditationSilence: 30, readIntentions: true };
        localStorage.setItem('rosary_settings', JSON.stringify({ ...settings, ...added }));
        const newFile = await OldBackupManager.parseBackupFile(fileOf(await BackupManager.exportData()));
        localStorage.removeItem('rosary_settings');
        OldBackupManager.applyDataToStorage(newFile.data);
        expect(JSON.parse(localStorage.getItem('rosary_settings')!)).toEqual({ ...settings, ...added });
    });

    it('takes a file with intentions, keeps them as they are, and leaves out nothing else', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const intentions = JSON.stringify([{ id: '1766700000003-a', text: 'For Maria', addedOn: '2026-12-24', state: 'active', decade: 1, changedAt: 3 }]);
        localStorage.setItem('rosary_intentions_v1', intentions);
        const file = await BackupManager.exportData();
        const newFile = await OldBackupManager.parseBackupFile(fileOf(file));
        localStorage.clear();
        OldBackupManager.applyDataToStorage(newFile.data);
        expect(localStorage.getItem('rosary_intentions_v1')).toBe(intentions);
        expect(localStorage.getItem('rosary_prayer_history')).toBe(storageDumps.heavyUser.rosary_prayer_history);
        // And a file that the old app writes afterwards does not take them away here
        localStorage.setItem('rosary_intentions_v1', intentions);
        expect(JSON.parse(await OldBackupManager.exportData()).data).not.toHaveProperty('rosary_intentions_v1');
    });

    it('can still undo with the copy the new version leaves', () => {
        loadIntoStorage(storageDumps.heavyUser);
        localStorage.setItem('SYSTEM_PRE_IMPORT_BACKUP', BackupManager.preImportCopy());
        localStorage.setItem('rosary_prayer_history', '[]');
        expect(OldBackupManager.restorePreImportBackup()).toBe(true);
        expect(localStorage.getItem('rosary_prayer_history')).toBe(storageDumps.heavyUser.rosary_prayer_history);
    });
});

describe('choosing a file', () => {
    it.each([
        ['text that is not JSON', 'hello', 'not-a-backup'],
        ['a list', [], 'not-a-backup'],
        ['another JSON file', { name: 'x', version: '1.0.0', dependencies: {} }, 'not-a-backup'],
        ['a backup of another app', { version: '1.0', data: { steps: 5 } }, 'not-a-backup'],
        ['data that is a list', { version: '1.0', data: [] }, 'not-a-backup'],
        ['no version', { data: { rosary_prayer_history: [] } }, 'not-a-backup'],
        ['a version that never existed', { version: '0.5', data: { rosary_prayer_history: [] } }, 'not-a-backup'],
        ['a file of a newer app', { version: '3.0', data: { rosary_prayer_history: [] } }, 'newer-version'],
    ])('rejects %s', async (_what, content, problem) => {
        const error = await BackupManager.parseBackupFile(fileOf(content)).catch((reason) => reason);
        expect(error).toBeInstanceOf(BackupFileError);
        expect(error.problem).toBe(problem);
    });

    it('accepts its own file, also when it was saved as .txt', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const backup = await BackupManager.parseBackupFile(fileOf(await BackupManager.exportData(), 'backup.txt'));
        expect(backup.version).toBe('2.0');
        expect(backup.data.rosary_prayer_history).toHaveLength(400);
    });
});
