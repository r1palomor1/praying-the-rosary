import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BackupManager } from '../utils/backupManager';
import { getPrayerHistory } from '../utils/prayerHistory';
import { backups, loadIntoStorage, storageDumps } from './fixtures';
import { BackupManager as OldBackupManager } from './legacy/backupManager-34c862c';

const readFixture = (name: string) => readFileSync(`src/test/fixtures/${name}`, 'utf8');

/** True when a stored value that looks like JSON really is JSON. */
const isReadable = (raw: string) => {
    if (!raw.startsWith('[') && !raw.startsWith('{')) return true;
    try {
        JSON.parse(raw);
        return true;
    } catch {
        return false;
    }
};

describe('fixtures', () => {
    it.each(['backup-v1-full.json', 'backup-v1-minimal.json', 'backup-v1-other-bible-start.json'])(
        '%s is a backup file the app accepts',
        async (name) => {
            const parsed = await BackupManager.parseBackupFile(new File([readFixture(name)], name));
            expect(parsed.version).toBe('1.0');
            expect(parsed.data.rosary_prayer_history).not.toHaveLength(0);
        },
    );

    it('the full backup has the amounts the plan asks for', () => {
        const { data } = backups.full;
        const dates = data.rosary_prayer_history.map((e: { date: string }) => e.date).sort();
        expect(data.rosary_prayer_history).toHaveLength(400);
        expect([dates[0], dates.at(-1)]).toEqual(['2025-10-23', '2026-12-22']);
        expect(data.bible_completed_days).toHaveLength(90);
        expect(data.ai_saved_reflections).toHaveLength(5);
        expect(data.sermonAI_saved_sermons).toHaveLength(5);
    });

    it('the full backup is exactly what the app of commit 34c862c exports for the heavy user', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const exported = JSON.parse(await OldBackupManager.exportData());
        expect(exported.version).toBe('1.0');
        expect(exported.data).toEqual(backups.full.data);
    });

    it('the minimal backup holds only the Rosary history', () => {
        expect(Object.keys(backups.minimal.data)).toEqual(['rosary_prayer_history']);
    });

    it('the third backup has a different Bible start and fewer days', () => {
        expect(backups.otherBibleStart.data.bible_start_date).not.toBe(backups.full.data.bible_start_date);
        expect(backups.otherBibleStart.data.bible_completed_days.length).toBeLessThan(
            backups.full.data.bible_completed_days.length,
        );
        expect(Object.keys(backups.otherBibleStart.data)).toEqual(Object.keys(backups.full.data));
    });

    it('every value in the heavy-user dump is readable', () => {
        expect(Object.entries(storageDumps.heavyUser).filter(([, raw]) => !isReadable(raw))).toEqual([]);
        loadIntoStorage(storageDumps.heavyUser);
        expect(getPrayerHistory()).toHaveLength(400);
    });

    it('the corrupt dump is broken in exactly one place: the Rosary history', () => {
        const broken = Object.entries(storageDumps.corrupt).filter(([, raw]) => !isReadable(raw));
        expect(broken).toEqual([['rosary_prayer_history', '[{"date":"2026-01-0']]);
    });
});
