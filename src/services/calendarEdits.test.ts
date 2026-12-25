import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToData } from '../data-safety/dataEvents';
import { BackupManager as OldBackupManager } from '../test/legacy/backupManager-34c862c';
import { BackupManager } from '../utils/backupManager';
import { calculateCurrentStreak } from '../utils/prayerHistory';
import { getEnhancedYTDStats } from '../utils/yearlyHistory';
import { importBackup } from './importBackup';
import { addRosary, removeRosary, rosariesOn } from './calendarEdits';
import { recordRosaryCompletion } from './completions';

const TODAY = '2026-12-23';
const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const history = () => read('rosary_prayer_history');
const store = (days: Record<string, string>) =>
    localStorage.setItem('rosary_prayer_history', JSON.stringify(Object.entries(days).map(([date, mysteryType]) => ({ date, mysteryType }))));

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
    return () => vi.useRealTimers();
});

describe('adding a forgotten Rosary', () => {
    it('joins the streak, in the order of the days, marked as added by hand', () => {
        store({ '2026-12-20': 'glorious', '2026-12-22': 'sorrowful', [TODAY]: 'glorious' });
        localStorage.setItem('rosary_last_completed', TODAY);
        expect(calculateCurrentStreak()).toBe(2);
        const announced = vi.fn();
        const stop = subscribeToData(['rosary'], announced);
        expect(addRosary('2026-12-21', 'joyful')).toBe(true);
        stop();
        expect(announced).toHaveBeenCalledTimes(1);
        expect(history().map((entry: { date: string }) => entry.date)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', TODAY]);
        expect(history()[1]).toEqual({ date: '2026-12-21', mysteryType: 'joyful', source: 'manual' });
        expect(calculateCurrentStreak()).toBe(4);
        expect(getEnhancedYTDStats(2026, 11, 'rosary').totalCompletions).toBe(4);
        expect(localStorage.getItem('rosary_last_completed'), 'a past day does not move it back').toBe(TODAY);
    });

    it('is refused for a future day and for one that is there already', () => {
        store({ [TODAY]: 'glorious' });
        expect(addRosary('2026-12-24', 'luminous')).toBe(false);
        expect(addRosary(TODAY, 'glorious')).toBe(false);
        expect(history()).toEqual([{ date: TODAY, mysteryType: 'glorious' }]);
        expect(addRosary(TODAY, 'joyful')).toBe(true);
        expect(rosariesOn(TODAY)).toEqual(['joyful', 'glorious']);
    });

    it('survives export and import, and the app of before Phase 1 accepts the file', async () => {
        store({ '2026-12-22': 'sorrowful' });
        addRosary('2026-12-21', 'joyful');
        const before = history();
        const text = await BackupManager.exportData();
        const file = () => new File([text], 'backup.json');

        localStorage.clear();
        OldBackupManager.applyDataToStorage((await OldBackupManager.parseBackupFile(file())).data);
        expect(history()).toEqual(before);

        localStorage.clear();
        expect(await importBackup(await BackupManager.parseBackupFile(file()), { mode: 'merge', sections: ['rosary'] })).toMatchObject({ ok: true });
        expect(history()).toEqual(before);
    });
});

describe('removing a Rosary', () => {
    it('leaves the rest alone, and Undo brings back exactly the same', () => {
        const before = [
            { date: '2026-12-21', mysteryType: 'joyful' },
            { date: '2026-12-22', mysteryType: 'joyful', source: 'manual', fromTheFuture: 7 },
            { date: '2026-12-22', mysteryType: 'sorrowful' },
            { date: TODAY, mysteryType: 'glorious' },
        ];
        localStorage.setItem('rosary_prayer_history', JSON.stringify(before));
        const undo = removeRosary('2026-12-22', 'joyful');
        expect(history()).toEqual([before[0], before[2], before[3]]);
        undo?.();
        expect(history()).toHaveLength(4);
        expect(history()).toEqual(expect.arrayContaining(before));
        expect(removeRosary('2026-12-20', 'joyful')).toBeNull();
    });

    it('of today: it can be prayed again, and Undo makes it finished again', () => {
        store({ '2026-12-21': 'joyful' });
        recordRosaryCompletion('glorious');
        const finished = localStorage.getItem('rosary_prayer_progress_glorious');
        const undo = removeRosary(TODAY, 'glorious');
        expect(localStorage.getItem('rosary_last_completed')).toBe('2026-12-21');
        expect(localStorage.getItem('rosary_prayer_progress_glorious')).toBeNull();
        undo?.();
        expect(rosariesOn(TODAY)).toEqual(['glorious']);
        expect(localStorage.getItem('rosary_last_completed')).toBe(TODAY);
        expect(localStorage.getItem('rosary_prayer_progress_glorious')).toBe(finished);
    });

    it('of today keeps an unfinished one in progress', () => {
        addRosary(TODAY, 'glorious');
        const inProgress = JSON.stringify({ mysteryType: 'glorious', currentStepIndex: 40, date: TODAY, language: 'en' });
        localStorage.setItem('rosary_prayer_progress_glorious', inProgress);
        removeRosary(TODAY, 'glorious');
        expect(localStorage.getItem('rosary_last_completed')).toBeNull();
        expect(localStorage.getItem('rosary_prayer_progress_glorious')).toBe(inProgress);
    });

    it('Undo never replaces what was prayed in the meantime', () => {
        recordRosaryCompletion('glorious');
        const undo = removeRosary(TODAY, 'glorious');
        recordRosaryCompletion('glorious');
        undo?.();
        expect(history()).toEqual([{ date: TODAY, mysteryType: 'glorious' }]);
    });
});
