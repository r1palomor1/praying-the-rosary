import { describe, expect, it } from 'vitest';
import { backups, storageDumps } from '../test/fixtures';
import { BackupManager } from '../utils/backupManager';
import { countData } from './counts';
import { HISTORY_QUARANTINE_KEY, JOURNEY_ARCHIVE_KEY } from './keyRegistry';
import { SECTIONS, planImport, type ImportChoices } from './mergeBackup';

type Stored = Record<string, string>;
const NOW = Date.parse('2026-12-23T16:00:00Z');

const { heavyUser, corrupt } = storageDumps;
const merge: ImportChoices = { mode: 'merge', sections: SECTIONS };
const replace: ImportChoices = { mode: 'replace', sections: SECTIONS };

const plan = (device: Stored, data: Record<string, unknown>, choices: ImportChoices = merge) => planImport(device, { data }, choices, NOW);

/** The device after an import. */
function after(device: Stored, data: Record<string, unknown>, choices: ImportChoices = merge): Stored {
    const { writes, removes } = plan(device, data, choices);
    return { ...Object.fromEntries(Object.entries(device).filter(([key]) => !removes.includes(key))), ...writes };
}

/** What a backup of this device holds. */
function dataOf(device: Stored): Record<string, unknown> {
    localStorage.clear();
    for (const [key, value] of Object.entries(device)) localStorage.setItem(key, value);
    const { data } = JSON.parse(BackupManager.preImportCopy());
    localStorage.clear();
    return data;
}

const store = (values: Record<string, unknown>): Stored =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
const read = (device: Stored, key: string) => JSON.parse(device[key] ?? 'null');

const rosary = (...entries: string[]) => entries.map((entry) => ({ date: entry.split(' ')[0], mysteryType: entry.split(' ')[1] }));
const days = (...dates: string[]) => dates.map((date) => ({ date }));
const saved = (id: string, response: string, more = {}) => ({ id, response, question: 'q', isTemporary: false, ...more });

const files = { full: backups.full.data, minimal: backups.minimal.data, otherBibleStart: backups.otherBibleStart.data } as Record<string, Record<string, unknown>>;
const devices: Record<string, Stored> = {
    'an empty phone': {},
    'the heavy user': heavyUser,
    'a damaged history': corrupt,
    'a phone with other data': store({
        rosary_prayer_history: rosary('2026-12-20 glorious', '2026-12-22 luminous', '2026-12-23 glorious'),
        sacred_prayer_history: days('2026-12-22', '2026-12-23'),
        rosary_start_date: '2026-12-01',
        bible_start_date: '2026-10-21',
        bible_completed_days: [1, 2, 50],
        bible_completed_chapters: { 1: ['Genesis 1'], 60: ['Ruth 1'] },
        ai_saved_reflections: [saved('1793633400000', 'My own text')],
        'dailyReadings_completed_2026-12-17': ['usccb-3'],
        rosary_settings: { language: 'es', volume: 0.3, fromTheFuture: 'keep' },
    }),
};

const everyMix = Object.keys(files).flatMap((file) => Object.keys(devices).flatMap((device) =>
    (['merge', 'replace'] as const).flatMap((mode) => (['device', 'backup'] as const).map((bible) => [mode, file, device, bible] as const))));

describe('every fixture into every phone', () => {
    it.each(everyMix)('%s "%s" into %s, Bible: %s', (mode, file, device, bible) => {
        const choices: ImportChoices = { mode, bible, sections: SECTIONS };
        const start = devices[device];
        const first = after(start, files[file], choices);

        // The same file again changes nothing.
        const second = plan(first, files[file], choices);
        expect(second.writes).toEqual({});
        expect(second.removes).toEqual([]);

        // Nothing outside the backup is touched, apart from copies of damaged text and the position in a chapter.
        for (const key of ['rosary_prayer_progress_glorious', 'rosary_session', 'a_key_from_the_future', 'app_settings', 'SYSTEM_PRE_IMPORT_BACKUP']) {
            expect(first[key], key).toBe(start[key]);
        }
        // Damaged text is never thrown away.
        if (start === corrupt) expect(Object.values(first)).toContain(corrupt.rosary_prayer_history);

        // The numbers shown are the numbers stored.
        const { summary } = plan(start, files[file], choices);
        const counts = countData(first, NOW);
        expect([summary.sections.rosary.after, summary.sections.sacred.after, summary.sections.bible.after, summary.sections.ai.after])
            .toEqual([counts.rosary, counts.sacred, counts.bibleDays, counts.reflections]);
        for (const section of ['rosary', 'sacred', 'ai'] as const) {
            const { device: before, after: now, added, lost } = summary.sections[section];
            expect(before + added - lost, section).toBe(now);
        }
        if (mode === 'merge') expect(SECTIONS.map((section) => summary.sections[section].lost)).toEqual([0, 0, 0, 0, 0, 0]);
    });
});

describe('merge', () => {
    it('gives the same history whichever phone imports from the other', () => {
        const { 'the heavy user': a, 'a phone with other data': b } = devices;
        const [ab, ba] = [after(a, dataOf(b), { ...merge, bible: 'device' }), after(b, dataOf(a), { ...merge, bible: 'backup' })];
        for (const key of ['rosary_prayer_history', 'sacred_prayer_history', 'bible_completion_history', 'dailyReadings_history',
            'dailyReadings_completed_2026-12-17', 'bible_start_date', 'bible_completed_days', 'bible_completed_chapters']) {
            expect(ab[key], key).toBe(ba[key]);
        }
        const texts = (device: Stored) => read(device, 'ai_saved_reflections').map((item: { response: string }) => item.response).sort();
        expect(texts(ab)).toEqual(texts(ba));
        expect(texts(ab)).toHaveLength(6);
    });

    it('Rosaries: one per day and mystery, in order of date', () => {
        const device = store({ rosary_prayer_history: rosary('2026-12-01 joyful', '2026-12-03 joyful') });
        const file = { rosary_prayer_history: rosary('2026-11-30 glorious', '2026-12-01 joyful', '2026-12-01 glorious') };
        expect(read(after(device, file), 'rosary_prayer_history')).toEqual(
            rosary('2026-11-30 glorious', '2026-12-01 glorious', '2026-12-01 joyful', '2026-12-03 joyful'));
        expect(plan(device, file).summary.sections.rosary).toEqual({ device: 2, file: 3, after: 4, added: 2, lost: 0 });
    });

    it('when one list contains the other, a day keeps its order', () => {
        const all = rosary('2026-12-01 joyful', '2026-12-01 glorious', '2026-12-02 sorrowful', '2026-12-02 luminous');
        const some = [{ ...all[2], note: 'mine' }];
        expect(read(after({}, { rosary_prayer_history: all }), 'rosary_prayer_history')).toEqual(all);
        expect(read(after(store({ rosary_prayer_history: some }), { rosary_prayer_history: all }), 'rosary_prayer_history')).toEqual([all[0], all[1], some[0], all[3]]);
        expect(plan(store({ rosary_prayer_history: all }), { rosary_prayer_history: rosary('2026-12-02 sorrowful') }).writes).toEqual({});
    });

    it('fields of an entry that only one side knows are kept', () => {
        const device = store({ rosary_prayer_history: [{ date: '2026-12-01', mysteryType: 'joyful', note: 'mine' }] });
        const file = { rosary_prayer_history: [{ date: '2026-12-01', mysteryType: 'joyful', note: 'other', minutes: 21 }] };
        expect(read(after(device, file), 'rosary_prayer_history')).toEqual([{ date: '2026-12-01', mysteryType: 'joyful', note: 'mine', minutes: 21 }]);
    });

    it('Sacred Prayers in an old Rosary history are set aside, not counted', () => {
        const file = { rosary_prayer_history: [...rosary('2026-01-01 joyful'), { date: '2026-01-01', mysteryType: 'sacred_prayers' }, null, 'x'] };
        const result = after({}, file);
        expect(read(result, 'rosary_prayer_history')).toEqual(rosary('2026-01-01 joyful'));
        expect(read(result, HISTORY_QUARANTINE_KEY)).toEqual([{ date: '2026-01-01', mysteryType: 'sacred_prayers' }]);
        expect(plan({}, file).summary.sections.rosary.file).toBe(1);
    });

    it('start dates: the device keeps its own, and the other one is offered', () => {
        const device = store({ rosary_start_date: '2026-03-01' });
        const file = { rosary_start_date: '2026-01-01', sacred_start_date: '2026-02-02' };
        expect(after(device, file)).toEqual({ rosary_start_date: '2026-03-01', sacred_start_date: '2026-02-02' });
        expect(plan(device, file).summary.startDates).toEqual([{ section: 'rosary', device: '2026-03-01', file: '2026-01-01', after: '2026-03-01' }]);
        expect(after(device, file, { ...merge, startDatesFromFile: ['rosary'] }).rosary_start_date).toBe('2026-01-01');
    });

    it('last completed: the later day', () => {
        const file = { rosary_last_completed: '2026-12-10', sacred_last_completed: '2026-12-10' };
        expect(after({ rosary_last_completed: '2026-12-09', sacred_last_completed: '2026-12-11' }, file))
            .toEqual({ rosary_last_completed: '2026-12-10', sacred_last_completed: '2026-12-11' });
    });

    it('Daily Readings: every reading of every day, and every day', () => {
        const device = store({ 'dailyReadings_completed_2026-12-01': ['usccb-1'], dailyReadings_history: ['2026-12-05'] });
        const file = { 'dailyReadings_completed_2026-12-01': ['usccb-0', 'usccb-1'], 'dailyReadings_completed_2026-12-02': ['reflection'], dailyReadings_history: ['2026-12-04'] };
        const result = after(device, file);
        expect(read(result, 'dailyReadings_completed_2026-12-01')).toEqual(['usccb-0', 'usccb-1']);
        expect(read(result, 'dailyReadings_completed_2026-12-02')).toEqual(['reflection']);
        expect(read(result, 'dailyReadings_history')).toEqual(['2026-12-04', '2026-12-05']);
        expect(plan(device, file).summary.sections.readings).toEqual({ device: 2, file: 3, after: 4, added: 2, lost: 0 });
    });

    it('settings: field by field, the file wins, unknown fields stay, and nonsense is not taken', () => {
        const device = store({ rosary_settings: { language: 'es', volume: 0.3, mine: 1 }, rosary_reminder_enabled: 'true' });
        const file = { rosary_settings: { language: 'fr', volume: 0.8, speechRate: 'fast', theirs: 2 }, rosary_language: 'xx', rosary_reminder_enabled: 'false' };
        const result = after(device, file);
        expect(read(result, 'rosary_settings')).toEqual({ language: 'es', volume: 0.8, mine: 1, theirs: 2 });
        expect(result.rosary_reminder_enabled).toBe('false');
        expect(result.rosary_language).toBeUndefined();

        const announcement = (chosen: unknown) => read(after(device, { rosary_settings: { announcement: chosen } }), 'rosary_settings').announcement;
        expect(announcement('full')).toBe('full');
        expect(announcement('loud')).toBeUndefined();

        const settings = (more: object) => read(after(device, { rosary_settings: more }), 'rosary_settings');
        const voices = { prayerVoice: 'phone', keepScreenOn: false, voiceNames: { en: { leader: 'Samantha' }, es: { response: 'Jorge' } }, readingVoices: { en: 'female', es: 'male' } };
        expect(settings(voices)).toMatchObject(voices);
        const praying = { beadVibration: true, meditationSilence: 30, readIntentions: true };
        expect(settings(praying)).toMatchObject(praying);
        for (const field of ['prayerVoice', 'keepScreenOn', 'voiceNames', 'readingVoices', 'beadVibration', 'meditationSilence', 'readIntentions']) {
            for (const unusable of ['loud', 7, null, ['x'], { en: 'Samantha' }, { en: { leader: 3 } }]) expect(settings({ [field]: unusable })[field]).toBeUndefined();
        }
    });

    it('your own text for an inspiration stays; the file is used when there is none', () => {
        expect(after({ sermonAI_customText: 'mine' }, { sermonAI_customText: 'theirs' }).sermonAI_customText).toBe('mine');
        expect(after({}, { sermonAI_customText: 'theirs' }).sermonAI_customText).toBe('theirs');
        expect(after({ sermonAI_customText: 'mine' }, { sermonAI_customText: 'theirs' }, replace).sermonAI_customText).toBe('theirs');
    });
});

describe('saved AI items', () => {
    const KEY = 'ai_saved_reflections';
    const ids = (device: Stored) => read(device, KEY).map((item: { id: string }) => item.id);

    it('same id, different text: both are kept, the second one with a new id, also after a second import', () => {
        const device = store({ [KEY]: [saved('200', 'mine')] });
        const file = { [KEY]: [saved('300', 'new'), saved('200', 'theirs')] };
        const once = after(device, file);
        expect(read(once, KEY)).toEqual([saved('300', 'new'), saved('200', 'mine'), saved('200-2', 'theirs')]);
        expect(plan(once, file).writes).toEqual({});
        expect(plan(once, dataOf(once)).writes).toEqual({});
    });

    it('saved or starred on either side stays so, and a stored translation is taken over', () => {
        const device = store({ [KEY]: [saved('200', 'text', { isTemporary: true, timestamp: NOW, isFavorite: false })] });
        const file = { [KEY]: [saved('200', 'text', { isFavorite: true, response_translated: 'texto' })] };
        expect(read(after(device, file), KEY)).toEqual([
            { ...saved('200', 'text'), timestamp: NOW, isFavorite: true, isTemporary: false, response_translated: 'texto' },
        ]);
    });

    it('unsaved answers older than 48 hours are left in the file, because the app would delete them', () => {
        const hoursAgo = (hours: number) => NOW - hours * 3_600_000;
        const file = { [KEY]: [saved('2', 'recent', { isTemporary: true, timestamp: hoursAgo(47) }), saved('1', 'old', { isTemporary: true, timestamp: hoursAgo(49) })] };
        expect(ids(after({}, file))).toEqual(['2']);
        expect(plan({}, file).summary.sections.ai).toEqual({ device: 0, file: 1, after: 1, added: 1, lost: 0 });
    });
});

describe('the Bible journey', () => {
    const journey = (start: string, completed: number[], chapters: Record<string, string[]> = {}) =>
        ({ bible_start_date: start, bible_completed_days: completed, bible_completed_chapters: chapters });
    const device = store({ ...journey('2026-10-01', [1, 2, 10], { 11: ['A'] }), bible_chapter_chunk_progress: { '12_B': 3 } });
    const past = (result: Stored) => read(result, JOURNEY_ARCHIVE_KEY);

    it('same start: days as numbers in order, and chapters, of both', () => {
        const result = after(device, journey('2026-10-01', [100, 9, 2], { 11: ['A', 'C'], 12: ['D'] }));
        expect(result.bible_completed_days).toBe('[1,2,9,10,100]');
        expect(read(result, 'bible_completed_chapters')).toEqual({ 11: ['A', 'C'], 12: ['D'] });
        expect(result.bible_chapter_chunk_progress).toBe(device.bible_chapter_chunk_progress);
        expect(past(result)).toBeNull();
    });

    it('a chapter that was read in the other language is not a loss, and both names stay', () => {
        const spanish = store(journey('2026-10-01', [1], { 2: ['Génesis 3', 'Salmos 104'] }));
        const file = journey('2026-10-01', [1], { 2: ['Genesis 3', 'Psalms 104'] });
        expect(plan(spanish, file, { ...merge, mode: 'replace' }).summary.bible.lostChapters).toBe(0);
        expect(read(after(spanish, file), 'bible_completed_chapters')).toEqual({ 2: ['Génesis 3', 'Salmos 104', 'Genesis 3', 'Psalms 104'] });
    });

    it('one side without a start date: the same journey', () => {
        const file = journey('2026-10-01', [3]);
        expect(after(store({ bible_completed_days: [1] }), file)).toMatchObject({ bible_start_date: '2026-10-01', bible_completed_days: '[1,3]' });
        expect(after(device, { bible_completed_days: [3] })).toMatchObject({ bible_start_date: '2026-10-01', bible_completed_days: '[1,2,3,10]' });
    });

    it('different starts: asks, and until then changes nothing', () => {
        const undecided = plan(device, journey('2026-11-01', [1, 2]));
        expect(undecided.summary.bible).toMatchObject({ needsChoice: true, device: { startDate: '2026-10-01', days: 3 }, file: { startDate: '2026-11-01', days: 2 } });
        expect(undecided.writes).toEqual({});
        expect(undecided.archive).toEqual([]);
    });

    it('different starts, the one in the file: the device journey is kept with its place in a chapter', () => {
        const file = journey('2026-11-01', [1, 2], { 3: ['X'] });
        const result = after(device, file, { ...merge, bible: 'backup' });
        expect(result).toMatchObject({ bible_start_date: '2026-11-01', bible_completed_days: '[1,2]', bible_completed_chapters: '{"3":["X"]}' });
        expect(result).not.toHaveProperty('bible_chapter_chunk_progress');
        expect(past(result)).toEqual([{
            start_date: '2026-10-01', completed_days: [1, 2, 10], completed_chapters: { 11: ['A'] }, chunk_progress: { '12_B': 3 }, archived_at: new Date(NOW).toISOString(),
        }]);
        expect(plan(device, file, { ...merge, bible: 'backup' }).archive).toEqual(past(result));
    });

    it('different starts, the one on the device: the other is kept, once, also after another import', () => {
        const file = journey('2026-11-01', [1, 2]);
        const choices: ImportChoices = { ...merge, bible: 'device' };
        const once = after(device, file, choices);
        expect(once.bible_completed_days).toBe(device.bible_completed_days);
        expect(past(once)).toMatchObject([{ start_date: '2026-11-01', completed_days: [1, 2] }]);
        const twice = after(once, journey('2026-11-01', [2, 3]), choices);
        expect(past(twice)).toMatchObject([{ start_date: '2026-11-01', completed_days: [1, 2, 3] }]);
        // Choosing it later takes it out of the past journeys again, with everything read in it.
        const chosen = after(twice, file, { ...merge, bible: 'backup' });
        expect(chosen.bible_completed_days).toBe('[1,2,3]');
        expect(past(chosen).map((item: { start_date: string }) => item.start_date)).toEqual(['2026-10-01']);
    });

    it('a file without progress never replaces a journey, and nothing is asked', () => {
        for (const choices of [merge, replace]) {
            const empty = plan(device, journey('2026-11-01', []), choices);
            expect(empty.writes).toEqual({});
            expect(empty.summary.bible.needsChoice).toBe(false);
        }
    });

    it('Replace: the file is used, and a different journey on the device is kept', () => {
        const other = after(device, journey('2026-11-01', [1]), replace);
        expect(other.bible_completed_days).toBe('[1]');
        expect(past(other)).toMatchObject([{ start_date: '2026-10-01', completed_days: [1, 2, 10] }]);

        const same = plan(device, journey('2026-10-01', [1, 3]), replace);
        expect(same.writes.bible_completed_days).toBe('[1,3]');
        expect(same.summary.sections.bible).toEqual({ device: 3, file: 2, after: 2, added: 1, lost: 2 });
        // The file says nothing about chapters, so they stay.
        expect(same.writes).not.toHaveProperty('bible_completed_chapters');
        expect(plan(device, journey('2026-10-01', [1, 2, 10], { 20: ['Z'] }), replace).summary.bible.lostChapters).toBe(1);
    });

    it('the copy from a Bible reset is taken whole or not at all, and the other one is kept', () => {
        const copy = (start: string, completed: number[]) => ({
            bible_backup_start_date: start, bible_backup_days: completed, bible_backup_chapters: { 1: ['A'] }, bible_backup_timestamp: `${start}T10:00:00.000Z`,
        });
        expect(after({}, copy('2026-01-01', [1, 2]))).toEqual(store(copy('2026-01-01', [1, 2])));

        const own = store(copy('2025-01-01', [1, 2, 3]));
        const merged = after(own, copy('2026-01-01', [1, 2]));
        expect(merged).toMatchObject(own);
        expect(past(merged)).toMatchObject([{ start_date: '2026-01-01', completed_days: [1, 2] }]);

        const replaced = after(own, copy('2026-01-01', [1, 2]), replace);
        expect(replaced).toMatchObject(store(copy('2026-01-01', [1, 2])));
        expect(past(replaced)).toMatchObject([{ start_date: '2025-01-01', completed_days: [1, 2, 3] }]);
    });

    it('finished journeys: every one once', () => {
        const finished = (start: string, end: string) => ({ start_date: start, completion_date: end });
        const own = store({ bible_completion_history: [finished('2025-01-01', '2025-12-31')] });
        const file = { bible_completion_history: [finished('2025-01-01', '2025-12-31'), finished('2024-01-01', '2024-12-30')] };
        expect(read(after(own, file), 'bible_completion_history')).toEqual([finished('2024-01-01', '2024-12-30'), finished('2025-01-01', '2025-12-31')]);
        expect(plan(own, { bible_completion_history: [finished('2024-01-01', '2024-12-30')] }, replace).summary.bible.lostFinished).toBe(1);
    });
});

describe('replace', () => {
    it('uses the file, and says in numbers what would be lost', () => {
        const device = store({
            rosary_prayer_history: rosary('2026-12-01 joyful', '2026-12-02 joyful'), sacred_prayer_history: days('2026-12-01'),
            ai_saved_reflections: [saved('5', 'mine')], rosary_start_date: '2026-03-01', rosary_last_completed: '2026-12-02',
        });
        const file = {
            rosary_prayer_history: rosary('2026-12-01 joyful'), sacred_prayer_history: days('2026-11-01'),
            ai_saved_reflections: [saved('6', 'theirs')], rosary_start_date: '2026-01-01', rosary_last_completed: '2026-12-01',
        };
        expect(after(device, file, replace)).toEqual(store(file));
        const { sections } = plan(device, file, replace).summary;
        expect([sections.rosary.lost, sections.sacred.lost, sections.ai.lost]).toEqual([1, 1, 1]);
    });

    it('Daily Readings are one list: days not in the file go, and are counted', () => {
        const device = store({ 'dailyReadings_completed_2026-12-01': ['usccb-0', 'usccb-1'], 'dailyReadings_completed_2026-12-02': ['usccb-0'] });
        const file = { 'dailyReadings_completed_2026-12-01': ['usccb-0'] };
        const result = plan(device, file, replace);
        expect(result.removes).toEqual(['dailyReadings_completed_2026-12-02']);
        expect(result.summary.sections.readings).toEqual({ device: 2, file: 1, after: 1, added: 0, lost: 2 });
        // A file without any Daily Readings removes nothing.
        expect(plan(device, backups.minimal.data, replace).removes).toEqual([]);
    });
});

describe('what never happens', () => {
    const empties = { rosary_prayer_history: [], sacred_prayer_history: null, bible_completed_days: [], bible_completed_chapters: {}, bible_start_date: null,
        ai_saved_reflections: [], rosary_start_date: '', rosary_settings: {}, 'dailyReadings_completed_2026-12-17': [], dailyReadings_history: [] };
    const nonsense = { rosary_prayer_history: 'x', sacred_prayer_history: { a: 1 }, bible_completed_days: 'x', bible_completed_chapters: [1], bible_start_date: 5,
        ai_saved_reflections: { id: 1 }, rosary_start_date: 'soon', rosary_settings: 'dark', sermonAI_saved_sermons: [null, 5, {}], sacred_last_completed: ['x'] };

    it.each([['merge', merge], ['replace', replace]] as const)('%s: an empty or unusable value clears nothing', (_mode, choices) => {
        expect(plan(heavyUser, empties, choices)).toMatchObject({ writes: {}, removes: [], archive: [] });
        expect(plan(heavyUser, nonsense, choices)).toMatchObject({ writes: {}, removes: [], archive: [] });
        expect(plan(heavyUser, nonsense, choices).summary.unusable.sort()).toEqual(
            ['ai_saved_reflections', 'bible_completed_chapters', 'bible_completed_days', 'rosary_prayer_history', 'rosary_settings', 'sacred_last_completed', 'sacred_prayer_history']);
    });

    it('a section that is not ticked is not touched', () => {
        const result = plan(devices['a phone with other data'], backups.full.data, { mode: 'replace', sections: ['sacred'] });
        expect(Object.keys(result.writes).sort()).toEqual(['sacred_last_completed', 'sacred_prayer_history', 'sacred_start_date'].filter((key) => key in backups.full.data));
        expect(result.removes).toEqual([]);
        expect(result.summary.sections.rosary).toMatchObject({ device: 3, after: 3, added: 0, lost: 0 });
    });

    it('keys nobody knows, prayers in progress and safety copies in a file are not stored', () => {
        const result = plan({}, { a_key_from_the_future: { x: 1 }, rosary_session: { x: 1 }, SYSTEM_PRE_IMPORT_BACKUP: 'x', toString: 'x' });
        expect(result.writes).toEqual({});
        expect(result.summary.unknown).toEqual(['a_key_from_the_future', 'toString']);
    });

    it('the values given are not changed', () => {
        const [device, data] = [structuredClone(devices['a phone with other data']), structuredClone(backups.full.data)];
        plan(device, data, { ...merge, bible: 'backup' });
        expect(device).toEqual(devices['a phone with other data']);
        expect(data).toEqual(backups.full.data);
    });
});

describe('intentions', () => {
    const KEY = 'rosary_intentions_v1';
    const one = (id: string, text: string, changedAt: number, more = {}) => ({ id, text, addedOn: '2026-12-20', state: 'active', changedAt, ...more });
    const phone = store({ [KEY]: [one('300-c', 'Peace', 300), one('100-a', 'For Maria', 100)] });
    const other = store({ [KEY]: [one('200-b', 'For Ana', 200), one('100-a', 'For Maria', 500, { state: 'answered', answeredOn: '2026-12-22' })] });

    it('survive export and import on an empty phone, letter by letter', () => {
        expect(after({}, dataOf(phone))[KEY]).toBe(phone[KEY]);
        expect(after({}, dataOf(phone), replace)[KEY]).toBe(phone[KEY]);
    });

    it('of two devices are all kept, and the later change of the same one counts, whoever imports from whom', () => {
        const result = after(phone, dataOf(other));
        expect(read(result, KEY).map(({ text, state }: { text: string; state: string }) => [text, state])).toEqual([['Peace', 'active'], ['For Ana', 'active'], ['For Maria', 'answered']]);
        expect(after(other, dataOf(phone))[KEY]).toBe(result[KEY]);
        expect(plan(result, dataOf(other)).writes).toEqual({});
        expect(plan(phone, dataOf(other)).summary.intentions).toEqual({ device: 2, file: 2, after: 3, added: 1, lost: 0 });
    });

    it('Replace says which would be removed, and a file without any removes none', () => {
        expect(plan(phone, dataOf(other), replace).summary.intentions).toEqual({ device: 2, file: 2, after: 2, added: 1, lost: 1 });
        for (const data of [files.full, { [KEY]: [] }, { [KEY]: null }, { [KEY]: 'x' }, { [KEY]: [{ id: 5 }, null, one('', 'x', 1), one('1-x', '  ', 1)] }]) {
            for (const choices of [merge, replace]) expect(after(phone, data, choices)[KEY]).toBe(phone[KEY]);
        }
    });

    it('stay out when Rosary is not ticked', () => {
        const { writes, summary } = plan(phone, dataOf(other), { mode: 'replace', sections: ['sacred'] });
        expect(writes).toEqual({});
        expect(summary.intentions).toEqual({ device: 2, file: 2, after: 2, added: 0, lost: 0 });
    });

    it('that this version cannot read stay on the device', () => {
        const future = { id: '250-f', kind: 'novena' };
        const device = store({ [KEY]: [future, ...read(phone, KEY)] });
        expect(read(after(device, dataOf(other)), KEY)).toContainEqual(future);
    });
});
