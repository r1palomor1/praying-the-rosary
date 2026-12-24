import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isBackupDue, snoozeBackupReminder } from './backupReminder';

const at = (month: number, day: number, hour = 9, year = 2026) => vi.setSystemTime(new Date(year, month - 1, day, hour));
const rosaries = (count: number) => localStorage.setItem('rosary_prayer_history', JSON.stringify(
    Array.from({ length: count }, (_, i) => ({ date: `2026-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, '0')}`, mysteryType: 'joyful' }))));

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(12, 23);
    rosaries(30);
    return () => vi.useRealTimers();
});

describe('the backup reminder', () => {
    it('needs 30 Rosaries', () => {
        expect(isBackupDue()).toBe(true);
        rosaries(29);
        expect(isBackupDue()).toBe(false);
        localStorage.removeItem('rosary_prayer_history');
        expect(isBackupDue()).toBe(false);
    });

    it('comes 45 days after the last export, counted in days on the person\'s own clock', () => {
        at(11, 1, 22);
        localStorage.setItem('backup_last_exported_at', new Date().toISOString());
        expect(isBackupDue()).toBe(false);
        at(12, 15, 23);
        expect(isBackupDue()).toBe(false);
        at(12, 16, 0);
        expect(isBackupDue()).toBe(true);
    });

    it('"Not now" hides it for 30 days', () => {
        snoozeBackupReminder();
        expect(localStorage.getItem('backup_reminder_snoozed_until')).toBe('2027-01-22');
        expect(isBackupDue()).toBe(false);
        at(1, 21, 23, 2027);
        expect(isBackupDue()).toBe(false);
        at(1, 22, 0, 2027);
        expect(isBackupDue()).toBe(true);
    });

    it('is not silenced for years by a clock that was wrong, or by text that is not a date', () => {
        for (const wrong of ['2031-01-01', 'soon', '']) {
            localStorage.setItem('backup_reminder_snoozed_until', wrong);
            localStorage.setItem('backup_last_exported_at', wrong);
            expect(isBackupDue(), wrong).toBe(true);
        }
    });
});
