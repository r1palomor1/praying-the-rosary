import { describe, expect, it } from 'vitest';
import { loadIntoStorage, storageDumps } from '../test/fixtures';
import { listSourceFiles, scanStorageKeys, type KeyUse } from '../test/storageKeyScan';
import { BackupManager as OldBackupManager } from '../test/legacy/backupManager-34c862c';
import { BackupManager } from '../utils/backupManager';
import {
    HISTORY_QUARANTINE_KEY, IMPORT_UNDO_KEY, INTENTIONS_KEY, JOURNEY_ARCHIVE_KEY, KEY_REGISTRY, LAST_EXPORT_KEY, LITURGICAL_DAY_KEY, PROGRESS_ARCHIVE_KEY, REMINDER_SNOOZE_KEY,
    backupKeys, findKeyEntry, isKnownKey, keysForGroup,
} from './keyRegistry';

/**
 * Places where the key is only known while the app runs: loops over keys that
 * are already stored, or keys that come from a backup file. Each is listed by
 * file and by how the key is written, so a new one has to be added on purpose.
 */
const KEYS_KNOWN_ONLY_AT_RUN_TIME = [
    'src/components/InspirationAIScreen.tsx key', // reads its own choices again after an import
    'src/data-safety/safeStorage.ts key', // the helpers themselves; their callers are scanned
    'src/data-safety/safeStorage.ts name', // loops over stored copies
    'src/data-safety/safeStorage.ts `${key}${UNREADABLE_MARK}${Date.now()}`',
    'src/data-safety/storeAll.ts key', // copies or changes stored keys as one, for snapshots, import and undo
    'src/services/resetProgress.ts key', // the stored prayers in progress, the session and continuous mode
    'src/utils/backupManager.ts key', // loops over stored keys, or keys from a file
    'src/utils/storage.ts key', // loops over stored keys
];

const isAllowed = ({ file, expression, candidates, exact }: KeyUse) => {
    if (!candidates) return KEYS_KNOWN_ONLY_AT_RUN_TIME.includes(`${file} ${expression}`);
    return exact ? candidates.every(isKnownKey) : candidates.some(isKnownKey);
};

const problems = (uses: KeyUse[]) =>
    uses
        .filter((use) => !isAllowed(use))
        .map((use) => `${use.file}:${use.line} uses ${use.expression}, which is not in keyRegistry.ts`);

const appUses = scanStorageKeys(listSourceFiles());

describe('key registry', () => {
    it('knows every storage key used in the source code', () => {
        expect(problems(appUses)).toEqual([]);
    });

    it('the scan really sees keys written as text, constants, constant objects and templates', () => {
        const found = new Set(appUses.flatMap((use) => use.candidates ?? []));
        expect(found).toContain('rosary_last_completed');
        expect(found).toContain('rosary_prayer_history');
        expect(found).toContain('rosary_session');
        expect(found).toContain('bible_completed_days');
        expect(found).toContain('dailyReadings_completed_2026-01-01');
        expect(found).toContain('rosary_prayer_progress_joyful');
        expect(appUses.length).toBeGreaterThan(150);
    });

    it.each([
        ['text', `localStorage.setItem('made_up_key', '1');`],
        ['a constant', `const MADE_UP = 'made_up_key'; localStorage.getItem(MADE_UP);`],
        ['a constant object', `const KEYS = { A: 'made_up_key' } as const; localStorage.removeItem(KEYS.A);`],
        ['a template', `export const f = (id: string) => localStorage.getItem(\`made_up_\${id}\`);`],
        ['one of two choices', `const pick = (a: boolean) => a ? 'rosary_start_date' as const : 'made_up_key' as const; localStorage.getItem(pick(true));`],
        ['window.localStorage', `window.localStorage.setItem('made_up_key', '1');`],
        ['an unlisted variable', `export const f = (name: string) => localStorage.getItem(name);`],
        ['a storage helper', `import { writeJson } from '../data-safety/safeStorage'; writeJson('made_up_key', []);`],
    ])('fails when a component uses a made-up key written as %s', (_how, code) => {
        const file = 'src/components/PretendScreen.tsx';
        expect(problems(scanStorageKeys([], { [file]: code }))).toEqual([expect.stringContaining(file)]);
    });

    it('covers every key of a heavy user, and only a future key is unknown', () => {
        const unknown = Object.keys(storageDumps.heavyUser).filter((key) => !isKnownKey(key));
        expect(unknown).toEqual(['a_key_from_the_future']);
    });

    it('has no entry the heavy-user fixture does not exercise, apart from the keys added since Phase 1', () => {
        const stored = Object.keys(storageDumps.heavyUser);
        const unused = KEY_REGISTRY.filter((entry) => !stored.some((key) => findKeyEntry(key) === entry)).map((e) => String(e.key));
        expect(unused.sort()).toEqual(
            ['/^.+__unreadable_\\d+$/', HISTORY_QUARANTINE_KEY, IMPORT_UNDO_KEY, INTENTIONS_KEY, JOURNEY_ARCHIVE_KEY, LAST_EXPORT_KEY, LITURGICAL_DAY_KEY, PROGRESS_ARCHIVE_KEY, REMINDER_SNOOZE_KEY, 'bible_backup_plan', 'bible_catch_up', 'bible_plan', 'prayer_engine_v2'].sort(),
        );
    });

    it('matches each stored key to one entry only, apart from safety copies', () => {
        for (const key of Object.keys(storageDumps.heavyUser)) {
            const matches = KEY_REGISTRY.filter((e) => (typeof e.key === 'string' ? e.key === key : e.key.test(key)));
            expect(matches.length, key).toBeLessThanOrEqual(1);
        }
        expect(findKeyEntry('rosary_prayer_history__unreadable_1767225600000')?.group).toBe('safety');
        expect(findKeyEntry('sermonAI_chunk_progress_1__unreadable_1767225600000')?.group).toBe('safety');
    });

    it('labels every key in English and Spanish', () => {
        for (const entry of KEY_REGISTRY) {
            expect(entry.label.en.trim(), String(entry.key)).not.toBe('');
            expect(entry.label.es.trim(), String(entry.key)).not.toBe('');
        }
    });

    it('a backup holds everything the old export held, plus the keys marked "add" in the plan', async () => {
        loadIntoStorage(storageDumps.heavyUser);
        const before = Object.keys(JSON.parse(await OldBackupManager.exportData()).data);
        const now = Object.keys(JSON.parse(await BackupManager.exportData()).data);
        expect(now.sort()).toEqual(backupKeys().sort());
        expect(before.filter((key) => !now.includes(key))).toEqual([]);
        const added = now.filter((key) => !before.includes(key));
        expect(added.sort()).toEqual(
            [
                'announce_fruit_in_decades',
                'bible_backup_chapters',
                'bible_backup_days',
                'bible_backup_start_date',
                'bible_backup_timestamp',
                'dailyReadings_history',
                'rosary_ai_settings',
                'rosary_highlight_preference',
                'rosary_reminder_enabled',
                'sacred_last_completed',
                'sermonAI_customText',
                'sermonAI_inputMode',
                'sermonAI_selectedReadingIdx',
                'sermonAI_selectedStarterId',
                'sermonAI_sermonLength',
                'sermonAI_sermonMode',
                'sermonAI_sermonTone',
            ].sort(),
        );
    });

    it('lists the stored keys of a group', () => {
        loadIntoStorage(storageDumps.heavyUser);
        expect(keysForGroup('sacred').sort()).toEqual(['sacred_last_completed', 'sacred_prayer_history', 'sacred_start_date']);
        expect(keysForGroup('readings')).toContain('dailyReadings_completed_2026-12-22');
    });
});
