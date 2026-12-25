import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToData } from '../data-safety/dataEvents';
import { recordRosaryCompletion, recordSacredCompletion } from './completions';

const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const at = (time: string) => vi.setSystemTime(new Date(time));

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('2026-12-23T10:00:00');
    return () => vi.useRealTimers();
});

describe('a finished Rosary', () => {
    it('is in the history, marked as today, and at the last step, in one go', () => {
        localStorage.setItem('rosary_settings', '{"language":"es"}');
        let seen: unknown;
        const stop = subscribeToData(['rosary'], () => {
            seen = [read('rosary_prayer_history'), localStorage.getItem('rosary_last_completed'), read('rosary_prayer_progress_glorious')];
        });
        recordRosaryCompletion('glorious');
        stop();
        expect(seen).toEqual([
            [{ date: '2026-12-23', mysteryType: 'glorious' }],
            '2026-12-23',
            expect.objectContaining({ mysteryType: 'glorious', currentStepIndex: 91, date: '2026-12-23', language: 'es' }),
        ]);
    });

    it('counts once a day for each mystery, and keeps what is there, also what this version does not know', () => {
        const before = [{ date: '2026-12-22', mysteryType: 'sorrowful', fromTheFuture: true }, { date: '2026-12-23', mysteryType: 'joyful', source: 'manual' }];
        localStorage.setItem('rosary_prayer_history', JSON.stringify(before));
        recordRosaryCompletion('glorious');
        recordRosaryCompletion('glorious');
        recordRosaryCompletion('joyful');
        expect(read('rosary_prayer_history')).toEqual([...before, { date: '2026-12-23', mysteryType: 'glorious' }]);
    });

    it('belongs to the day on which its last prayer ended', () => {
        at('2026-12-24T00:20:00');
        recordRosaryCompletion('glorious', new Date('2026-12-23T23:59:59'));
        expect(read('rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
        expect(localStorage.getItem('rosary_last_completed')).toBe('2026-12-23');
        expect(read('rosary_prayer_progress_glorious'), 'today is not finished').toBeNull();
    });

    it('never moves "last completed" back', () => {
        localStorage.setItem('rosary_last_completed', '2026-12-24');
        recordRosaryCompletion('glorious');
        expect(localStorage.getItem('rosary_last_completed')).toBe('2026-12-24');
    });

    it('is still in the history when the storage has room for nothing else', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem('rosary_prayer_history', '[]');
        (localStorage as unknown as { quota: number }).quota = 'rosary_prayer_history'.length + 50;
        recordRosaryCompletion('glorious');
        expect(read('rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
    });
});

it('finished Sacred Prayers count once a day, and their progress stays as it is', () => {
    localStorage.setItem('sacred_prayer_history', '[{"date":"2026-12-22"}]');
    recordSacredCompletion();
    recordSacredCompletion();
    expect(read('sacred_prayer_history')).toEqual([{ date: '2026-12-22' }, { date: '2026-12-23' }]);
    expect(localStorage.getItem('sacred_last_completed')).toBe('2026-12-23');
    expect(localStorage.getItem('rosary_prayer_progress_sacred_prayers')).toBeNull();
});
