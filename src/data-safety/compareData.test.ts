import { describe, expect, it } from 'vitest';
import { storageDumps } from '../test/fixtures';
import { compareData } from './compareData';
import { countData } from './counts';

const NOW = new Date(2026, 11, 23, 10).getTime();

describe('what a restore would change', () => {
    it('nothing, for the same data', () => {
        const { heavyUser } = storageDumps;
        for (const { now, then, removed, broughtBack } of Object.values(compareData(heavyUser, heavyUser, NOW))) {
            expect([then, removed, broughtBack]).toEqual([now, 0, 0]);
        }
    });

    it('counts like the list of restore points does', () => {
        const { rosary, sacred, bible, ai } = compareData({}, storageDumps.heavyUser, NOW);
        const counts = countData(storageDumps.heavyUser, NOW);
        expect([rosary.then, sacred.then, bible.then, ai.then]).toEqual([counts.rosary, counts.sacred, counts.bibleDays, counts.reflections]);
        expect(rosary.broughtBack).toBe(counts.rosary);
    });

    it('sees what would be removed, also when the totals are equal', () => {
        const now = { rosary_prayer_history: '[{"date":"2026-12-02","mysteryType":"joyful"}]', bible_start_date: '2026-12-01', bible_completed_days: '[1,2]', 'dailyReadings_completed_2026-12-01': '["a"]' };
        const then = { rosary_prayer_history: '[{"date":"2026-12-01","mysteryType":"joyful"}]', bible_start_date: '2026-01-01', bible_completed_days: '[1,2]' };
        const difference = compareData(now, then, NOW);
        expect(difference.rosary).toEqual({ now: 1, then: 1, removed: 1, broughtBack: 1 });
        expect(difference.bible).toEqual({ now: 2, then: 2, removed: 2, broughtBack: 2 });
        expect(difference.readings).toEqual({ now: 1, then: 0, removed: 1, broughtBack: 0 });
    });

    it('counts the intentions that would go away', () => {
        const list = (...ids: string[]) => ({ rosary_intentions_v1: JSON.stringify(ids.map((id) => ({ id, text: id, addedOn: '2026-12-24', state: 'active', changedAt: 1 }))) });
        expect(compareData(list('1-a', '2-b'), list('2-b')).intentions).toEqual({ now: 2, then: 1, removed: 1, broughtBack: 0 });
        expect(compareData(list('1-a'), {}).intentions).toEqual({ now: 1, then: 0, removed: 1, broughtBack: 0 });
    });

    it('works with text that cannot be read', () => {
        expect(() => compareData(storageDumps.corrupt, storageDumps.corrupt, NOW)).not.toThrow();
    });
});
