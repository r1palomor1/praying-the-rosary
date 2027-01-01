import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeToData } from '../data-safety/dataEvents';
import { listSourceFiles } from '../test/storageKeyScan';
import { addIntention, loadIntentions, markAsAnswered, prayAgain, removeIntention, rewriteIntention } from './intentions';

const KEY = 'rosary_intentions_v1';
const texts = () => loadIntentions().map(({ text }) => text);

beforeEach(() => {
    vi.useFakeTimers();
    // In the evening in Chicago, when it is already the next day in UTC
    vi.setSystemTime(new Date(2026, 11, 26, 21, 30));
    return () => vi.useRealTimers();
});

describe('the list of intentions', () => {
    it('stores nothing until the first one is added', () => {
        expect(loadIntentions()).toEqual([]);
        expect(addIntention('   ')).toBe(false);
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it('keeps the newest first, with the day on the clock of the person, and at most 140 letters', () => {
        addIntention('  For   Maria\n');
        vi.advanceTimersByTime(1_000);
        addIntention('x'.repeat(200), 3);
        expect(loadIntentions()).toEqual([
            { id: expect.stringMatching(/^\d{13}-\w+$/), text: 'x'.repeat(140), addedOn: '2026-12-26', state: 'active', decade: 3, changedAt: Date.now() },
            { id: expect.any(String), text: 'For Maria', addedOn: '2026-12-26', state: 'active', changedAt: Date.now() - 1_000 },
        ]);
    });

    it('is the same list as long as nothing changes, and tells the screens when it does', () => {
        const changed = vi.fn();
        const stop = subscribeToData(['rosary'], changed);
        addIntention('For Maria');
        expect(changed).toHaveBeenCalledTimes(1);
        expect(loadIntentions()).toBe(loadIntentions());
        stop();
    });

    it('an answered one becomes a thanksgiving with its day, and that can be undone or changed later', () => {
        addIntention('For Maria', 2);
        const [{ id }] = loadIntentions();
        const undo = markAsAnswered(id)!;
        expect(loadIntentions()).toEqual([expect.objectContaining({ id, state: 'answered', answeredOn: '2026-12-26', decade: 2, addedOn: '2026-12-26' })]);
        undo();
        expect(loadIntentions()[0]).toMatchObject({ state: 'active' });
        markAsAnswered(id);
        prayAgain(id);
        expect(loadIntentions()[0].state).toBe('active');
        expect(loadIntentions()[0]).not.toHaveProperty('answeredOn');
    });

    it('can be rewritten, also for another decade or for the whole Rosary', () => {
        addIntention('For Maria', 2);
        const [{ id }] = loadIntentions();
        expect(rewriteIntention(id, 'For Maria and Ana', 0)).toBe(true);
        expect(loadIntentions()[0]).toMatchObject({ id, text: 'For Maria and Ana' });
        expect(loadIntentions()[0]).not.toHaveProperty('decade');
        expect(rewriteIntention(id, ' ')).toBe(false);
        expect(rewriteIntention('gone', 'x')).toBe(false);
        expect(texts()).toEqual(['For Maria and Ana']);
    });

    it('a deleted one comes back to its place', () => {
        for (const text of ['one', 'two', 'three']) {
            addIntention(text);
            vi.advanceTimersByTime(10);
        }
        const undo = removeIntention(loadIntentions()[1].id)!;
        expect(texts()).toEqual(['three', 'one']);
        undo();
        undo();
        expect(texts()).toEqual(['three', 'two', 'one']);
    });

    it('leaves what a later version may have added, and copies text that cannot be read', () => {
        const future = { id: 'x', kind: 'novena' };
        localStorage.setItem(KEY, JSON.stringify([future]));
        addIntention('For Maria');
        expect(texts()).toEqual(['For Maria']);
        expect(JSON.parse(localStorage.getItem(KEY)!)).toContainEqual(future);

        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem(KEY, '[{"id": "1", "te');
        addIntention('For Ana');
        expect(texts()).toEqual(['For Ana']);
        expect(Object.keys(localStorage).filter((key) => key.startsWith(`${KEY}__unreadable_`))).toHaveLength(1);
    });

    it('says so when it could not be stored', () => {
        addIntention('For Maria');
        const [{ id }] = loadIntentions();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
        expect(addIntention('For Ana')).toBe(false);
        expect(markAsAnswered(id)).toBeNull();
        expect(removeIntention(id)).toBeNull();
        vi.restoreAllMocks();
        expect(texts()).toEqual(['For Maria']);
    });
});

describe('they are private', () => {
    it('only these files can reach them: nothing of the AI, of the lock screen, or that sends something', () => {
        const users = listSourceFiles().filter((file) => !/\.test\.tsx?$/.test(file) && /services\/intentions'|INTENTIONS_KEY|rosary_intentions/.test(readFileSync(file, 'utf8')));
        expect(users.map((file) => file.replaceAll('\\', '/').replace(/^.*?(?=src\/)/, '')).sort()).toEqual([
            'src/components/CompletionScreen.tsx', 'src/components/IntentionList.tsx', 'src/components/IntentionsSheet.tsx', 'src/components/MysteryScreen.tsx', 'src/components/PrayerOptionsSheet.tsx',
            'src/context/PrayerSessionProvider.tsx', 'src/data-safety/compareData.ts', 'src/data-safety/keyRegistry.ts', 'src/data-safety/mergeBackup.ts', 'src/services/intentions.ts',
        ]);
    });
});
