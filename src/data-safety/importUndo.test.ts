import { describe, expect, it } from 'vitest';
import { backups, storageDumps } from '../test/fixtures';
import { makeUndoRecord, planUndo } from './importUndo';
import { JOURNEY_ARCHIVE_KEY } from './keyRegistry';
import { SECTIONS, planImport, type ImportChoices } from './mergeBackup';

type Stored = Record<string, string>;
const NOW = Date.parse('2026-12-23T16:00:00Z');
const { heavyUser } = storageDumps;

const store = (values: Record<string, unknown>): Stored =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
const read = (device: Stored, key: string) => JSON.parse(device[key] ?? 'null');

function apply(device: Stored, changes: Record<string, string | null>): Stored {
    return Object.fromEntries(Object.entries({ ...device, ...changes }).filter((entry): entry is [string, string] => entry[1] !== null));
}

/** Imports, lets the person do something, and undoes the import. */
function importThenUndo(device: Stored, data: Record<string, unknown>, choices: Partial<ImportChoices>, since: (device: Stored) => Stored = (same) => same) {
    const { writes, removes } = planImport(device, { data }, { mode: 'merge', sections: SECTIONS, ...choices }, NOW);
    const changes = { ...writes, ...Object.fromEntries(removes.map((key) => [key, null])) };
    const imported = apply(device, changes);
    const record = makeUndoRecord(device, changes, NOW);
    const later = since(imported);
    const undone = apply(later, planUndo(later, record, NOW));
    return { imported, undone, again: planUndo(undone, record, NOW) };
}

const change = (key: string, edit: (value: never) => unknown) => (device: Stored): Stored => ({ ...device, [key]: JSON.stringify(edit(read(device, key) as never)) });
const saved = (id: string, response: string, more = {}) => ({ id, response, isTemporary: false, ...more });

const otherPhone = store({
    rosary_prayer_history: [{ date: '2026-12-20', mysteryType: 'glorious' }, { date: '2026-12-22', mysteryType: 'luminous' }],
    rosary_last_completed: '2026-12-22',
    sacred_prayer_history: [{ date: '2026-12-22' }],
    rosary_start_date: '2026-12-01',
    bible_start_date: '2026-10-21',
    bible_completed_days: [1, 2, 50],
    bible_completed_chapters: { 1: ['Genesis 1'], 60: ['Ruth 1'] },
    bible_chapter_chunk_progress: { '60_Ruth 2': 4 },
    ai_saved_reflections: [saved('1793633400000', 'My own text')],
    'dailyReadings_completed_2026-12-17': ['usccb-3'],
    'dailyReadings_completed_2026-12-19': ['usccb-0'],
    rosary_settings: { language: 'es', volume: 0.3, fromTheFuture: 'keep' },
});

describe('undo with nothing done since', () => {
    const cases = (['merge', 'replace'] as const).flatMap((mode) => (['device', 'backup'] as const).flatMap((bible) =>
        (['full', 'minimal', 'otherBibleStart'] as const).flatMap((file) =>
            Object.entries({ 'an empty phone': {}, 'the heavy user': heavyUser, 'another phone': otherPhone }).map(([name, device]) => [mode, file, name, bible, device as Stored] as const))));

    it.each(cases)('%s "%s" into %s, Bible: %s: exactly the old text', (mode, file, _name, bible, device) => {
        const { undone, again } = importThenUndo(device, backups[file].data, { mode, bible });
        expect(undone).toEqual(device);
        expect(again).toEqual({});
    });

    it('a damaged history gets its text back, and the copy of it stays', () => {
        const { undone } = importThenUndo(storageDumps.corrupt, backups.full.data, {});
        const copies = Object.keys(undone).filter((key) => !(key in storageDumps.corrupt));
        expect(copies).toEqual([`rosary_prayer_history__unreadable_${NOW}`]);
        expect(undone).toMatchObject(storageDumps.corrupt);
    });
});

describe('what was done since the import stays', () => {
    const { data } = backups.full;
    const undo = (choices: Partial<ImportChoices>, since: (device: Stored) => Stored) => importThenUndo(otherPhone, data, choices, since).undone;

    it.each(['merge', 'replace'] as const)('%s: a Rosary prayed since, and the date it was prayed', (mode) => {
        const today = { date: '2026-12-24', mysteryType: 'luminous' };
        const undone = undo({ mode, bible: 'device' }, (device) => ({
            ...change('rosary_prayer_history', (history: unknown[]) => [...history, today])(device), rosary_last_completed: '2026-12-24',
        }));
        expect(read(undone, 'rosary_prayer_history')).toEqual([...read(otherPhone, 'rosary_prayer_history'), today]);
        expect(undone.rosary_last_completed).toBe('2026-12-24');
        expect(undone.sacred_prayer_history).toBe(otherPhone.sacred_prayer_history);
    });

    it('a saved reflection: added, starred and deleted since', () => {
        const device = store({ ai_saved_reflections: [saved('3', 'three'), saved('2', 'two'), saved('1', 'one')] });
        const { undone } = importThenUndo(device, { ai_saved_reflections: [saved('9', 'from the file')] }, {},
            change('ai_saved_reflections', (items: { id: string }[]) => [
                saved('10', 'new'), ...items.filter(({ id }) => id !== '1').map((item) => (item.id === '2' ? { ...item, isFavorite: true } : item)),
            ]));
        expect(read(undone, 'ai_saved_reflections')).toEqual([saved('10', 'new'), saved('3', 'three'), saved('2', 'two', { isFavorite: true })]);
    });

    it('one setting changed since; the others go back', () => {
        const undone = undo({ sections: ['settings'] }, change('rosary_settings', (settings: object) => ({ ...settings, volume: 0.55 })));
        expect(read(undone, 'rosary_settings')).toEqual({ language: 'es', volume: 0.55, fromTheFuture: 'keep' });
        // The app writes its settings again after an import. That alone is not a change.
        const rewritten = undo({ sections: ['settings'] }, change('rosary_settings', ({ language, ...rest }: { language: string }) => ({ ...rest, language })));
        expect(rewritten.rosary_settings).toBe(otherPhone.rosary_settings);
    });

    it('a day of readings that Replace removed comes back, with what was read on that day since', () => {
        const undone = undo({ mode: 'replace' }, (device) => ({ ...device, 'dailyReadings_completed_2026-12-19': '["reflection"]' }));
        expect(read(undone, 'dailyReadings_completed_2026-12-19')).toEqual(['usccb-0', 'reflection']);
        expect(undone['dailyReadings_completed_2026-12-17']).toBe(otherPhone['dailyReadings_completed_2026-12-17']);
    });
});

describe('the Bible', () => {
    const journey = (start: string, days: number[], chapters = {}) => ({ bible_start_date: start, bible_completed_days: days, bible_completed_chapters: chapters });
    const device = store({ ...journey('2026-10-01', [1, 2, 3], { 4: ['A'] }), bible_chapter_chunk_progress: { '4_B': 2 } });
    const readDay = (day: number) => change('bible_completed_days', (days: number[]) => [...days, day]);
    const past = (stored: Stored) => read(stored, JOURNEY_ARCHIVE_KEY);

    it('same journey: only what came from the file is taken out', () => {
        const { undone } = importThenUndo(device, journey('2026-10-01', [2, 7, 8], { 4: ['A', 'C'] }), {}, (now) =>
            readDay(9)(change('bible_completed_chapters', () => ({ 4: ['A', 'C', 'D'] }))(now)));
        expect(undone).toMatchObject({ bible_start_date: '2026-10-01', bible_completed_days: '[1,2,3,9]', bible_completed_chapters: '{"4":["A","D"]}' });
        expect(undone.bible_chapter_chunk_progress).toBe(device.bible_chapter_chunk_progress);
        expect(past(undone)).toBeNull();
    });

    it('a day unmarked since stays unmarked', () => {
        const { undone } = importThenUndo(device, journey('2026-10-01', [7]), {}, change('bible_completed_days', (days: number[]) => days.filter((day) => day !== 2)));
        expect(undone.bible_completed_days).toBe('[1,3]');
    });

    it('other journey, nothing read since: the old one comes back and the other is gone', () => {
        const { imported, undone } = importThenUndo(device, journey('2026-11-01', [1]), { bible: 'backup' });
        expect(past(imported)).toHaveLength(1);
        expect(undone).toEqual(device);
    });

    it('other journey, read further: the old one comes back and the other becomes a past journey', () => {
        const { undone, again } = importThenUndo(device, journey('2026-11-01', [1]), { bible: 'backup' }, readDay(2));
        expect(undone).toMatchObject(device);
        expect(past(undone)).toMatchObject([{ start_date: '2026-11-01', completed_days: [1, 2] }]);
        expect(again).toEqual({});
    });

    it('other journey, and the person already went back to the old one and read on', () => {
        const { undone } = importThenUndo(device, journey('2026-11-01', [1]), { bible: 'backup' }, (now) => ({
            ...now, ...store(journey('2026-10-01', [1, 2, 3, 4])), [JOURNEY_ARCHIVE_KEY]: JSON.stringify([{ start_date: '2026-11-01', completed_days: [1], completed_chapters: {}, archived_at: 'x' }]),
        }));
        expect(undone.bible_completed_days).toBe('[1,2,3,4]');
        expect(past(undone)).toBeNull();
    });

    it('reset since the import: the reading before the import is still there', () => {
        const { undone } = importThenUndo(device, journey('2026-10-01', [7]), {}, (now) => ({
            ...now, bible_backup_days: now.bible_completed_days, bible_backup_start_date: '2026-10-01', bible_start_date: '2026-12-23', bible_completed_days: '[]', bible_completed_chapters: '{}',
        }));
        expect(undone).toMatchObject({ bible_start_date: '2026-12-23', bible_completed_days: '[]', bible_backup_days: '[1,2,3,7]' });
    });

    it('the copy of an earlier reset survives another reset', () => {
        const copy = (start: string, days: number[]) => ({ bible_backup_start_date: start, bible_backup_days: days, bible_backup_timestamp: `${start}T10:00:00Z` });
        const { undone } = importThenUndo(store(copy('2025-01-01', [1, 2])), copy('2026-01-01', [5]), { mode: 'replace' }, (now) => ({ ...now, ...store(copy('2026-12-23', [1])) }));
        expect(undone).toMatchObject(store(copy('2026-12-23', [1])));
        expect(past(undone)).toMatchObject([{ start_date: '2025-01-01', completed_days: [1, 2] }]);
    });
});

describe('backups with another Bible plan', () => {
    const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
    const inFile = (last: number, plan?: string) => ({ bible_start_date: '2027-01-01', bible_completed_days: upTo(last), bible_completed_chapters: {}, ...(plan && { bible_plan: plan }) });
    const bible = (last: number, plan?: string) => store(inFile(last, plan));
    const [first, gospel] = [undefined, 'gospel-2027'];

    it('an older file adds its days, and the plan of this device stays', () => {
        const device = bible(9, gospel);
        const { imported, undone, again } = importThenUndo(device, inFile(40), { bible: 'device' });
        expect(imported.bible_plan).toBe(gospel);
        expect(read(imported, 'bible_completed_days')).toEqual(upTo(9)); // The Gospel of the next days is still to be read
        expect(Object.keys(read(imported, 'bible_completed_chapters')).length).toBeGreaterThan(20);
        expect(undone).toEqual(device);
        expect(again).toEqual({});
    });

    it('a file of the new plan adds its days to a device with the first one', () => {
        const device = bible(9);
        const { imported, undone } = importThenUndo(device, inFile(40, gospel), { bible: 'device' });
        expect(imported.bible_plan).toBeUndefined();
        expect(read(imported, 'bible_completed_days')).toEqual(expect.arrayContaining(upTo(9)));
        expect(undone).toEqual(device);
    });

    it('an empty device takes the plan of the file, also on "Replace"', () => {
        for (const mode of ['merge', 'replace'] as const) for (const plan of [first, gospel]) {
            const { imported, undone } = importThenUndo({}, inFile(40, plan), { mode });
            expect(imported.bible_plan, mode).toBe(plan);
            expect(read(imported, 'bible_completed_days')).toEqual(upTo(40));
            expect(undone.bible_plan).toBeUndefined();
        }
    });

    it('a plan that was chosen before anything was read comes with the file', () => {
        const { imported, undone } = importThenUndo({}, { bible_start_date: '2027-01-01', bible_plan: gospel }, {});
        expect(imported).toMatchObject({ bible_start_date: '2027-01-01', bible_plan: gospel });
        expect(undone).toEqual({});
    });

    it('"Replace" gives exactly the days and the plan of the file, and the undo the ones of before', () => {
        for (const [mine, theirs] of [[first, gospel], [gospel, first]]) {
            const device = bible(60, mine);
            const { imported, undone } = importThenUndo(device, inFile(20, theirs), { mode: 'replace', bible: 'backup' });
            expect(imported.bible_plan).toBe(theirs);
            expect(read(imported, 'bible_completed_days')).toEqual(upTo(20));
            expect(undone).toEqual(device);
        }
    });

    it('what was read after the import stays after the undo, in the plan of before', () => {
        const { undone } = importThenUndo(bible(9), inFile(20, gospel), { mode: 'replace', bible: 'backup' }, change('bible_completed_days', (days: number[]) => [...days, 21]));
        expect(undone.bible_plan).toBeUndefined();
        expect(read(undone, 'bible_completed_days')).toEqual(upTo(9));
        expect(JSON.stringify(read(undone, 'bible_completed_chapters'))).toMatch(/Exodus|Genesis|Job/);
    });
});
