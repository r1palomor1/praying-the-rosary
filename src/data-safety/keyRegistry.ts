/**
 * The one list of every key this app keeps in `localStorage`.
 *
 * Export, import, reset, cleanup and snapshots must all use this list, so they
 * can never disagree about what belongs to the person praying.
 *
 * Rules (Part D of the refactor plan):
 * - Never rename a key, delete a key, or change what it means.
 * - A new key is added here in the same change that starts using it.
 *   `src/data-safety/keyRegistry.test.ts` fails when that is forgotten.
 */

export type KeyGroup = 'rosary' | 'sacred' | 'bible' | 'readings' | 'ai' | 'settings' | 'progress' | 'safety';

/** How a value from a backup or snapshot is combined with the one on this device. */
export type MergeRule =
    /** History entries, unique by `date` and `mysteryType`. */
    | 'union-date-mystery'
    /** History entries, unique by `date`. */
    | 'union-date'
    /** Finished Bible journeys, unique by `start_date` and `completion_date`. */
    | 'union-bible-history'
    /** Bible journeys that were put aside, unique by `start_date`. */
    | 'union-journeys'
    /** Plain lists of ids or dates. */
    | 'union-values'
    /** Saved AI items and intentions, unique by `id`. */
    | 'union-id'
    /** The device value wins; the other is used only when the device has none. */
    | 'keep-device'
    /** The later of two dates. */
    | 'later-date'
    /** Part of one Bible journey; the start date decides whether it can be combined. */
    | 'bible-journey'
    /** Preferences, combined field by field, unknown fields kept. */
    | 'settings'
    /** Never combined: work in progress on this device, or a safety copy. */
    | 'none';

export interface KeyEntry {
    /** The exact key, or a pattern for keys that contain a date or an id. */
    key: string | RegExp;
    group: KeyGroup;
    /** `json` is parsed; `text` is stored as plain text, such as a date. */
    kind: 'json' | 'text';
    includeInBackup: boolean;
    merge: MergeRule;
    label: { en: string; es: string };
}

/** Marks the raw copy kept when a stored value cannot be read. */
export const UNREADABLE_MARK = '__unreadable_';

/** Entries the start-up cleanup moved out of the Rosary history. */
export const HISTORY_QUARANTINE_KEY = 'rosary_history_quarantine_v1';

/** Where an unfinished prayer was left, kept when a new one of the same mystery begins on a later day. */
export const PROGRESS_ARCHIVE_KEY = 'rosary_prayer_progress_archive_v1';

/** What the person prays for. Private: only on this device and in backups. */
export const INTENTIONS_KEY = 'rosary_intentions_v1';

/** Bible journeys that are not the current one: put aside by an import, or when another one was made current. */
export const JOURNEY_ARCHIVE_KEY = 'bible_journey_archive_v1';

/** Since when the days of Bible in a Year count, after "Go on with today" in Catch up: `{ start_date, from_day }`. */
export const CATCH_UP_KEY = 'bible_catch_up';

/** What the last import changed, before and after, so that only that can be undone. */
export const IMPORT_UNDO_KEY = 'import_undo_v1';

/** The copy from before the last import that older versions of the app use for their own Undo. */
export const PRE_IMPORT_KEY = 'SYSTEM_PRE_IMPORT_BACKUP';

/** When a backup file was last saved or shared. */
export const LAST_EXPORT_KEY = 'backup_last_exported_at';

/** Until when "Not now" hides the backup reminder. */
export const REMINDER_SNOOZE_KEY = 'backup_reminder_snoozed_until';

/** Today in the Church, as last answered by the server, so Home can show it without waiting. */
export const LITURGICAL_DAY_KEY = 'liturgical_day_v1';

export const KEY_REGISTRY: readonly KeyEntry[] = [
    // Safety copies. First, so a copy of another key is recognized as a copy.
    { key: new RegExp(`^.+${UNREADABLE_MARK}\\d+$`), group: 'safety', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Copy of data that could not be read', es: 'Copia de datos que no se pudieron leer' } },
    { key: PRE_IMPORT_KEY, group: 'safety', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Copy from before the last import', es: 'Copia anterior a la última importación' } },
    { key: IMPORT_UNDO_KEY, group: 'safety', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'What the last import changed', es: 'Lo que cambió la última importación' } },
    { key: LAST_EXPORT_KEY, group: 'safety', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Time of the last backup', es: 'Momento de la última copia de seguridad' } },
    { key: REMINDER_SNOOZE_KEY, group: 'safety', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Backup reminder hidden until', es: 'Recordatorio de copia oculto hasta' } },
    { key: HISTORY_QUARANTINE_KEY, group: 'safety', kind: 'json', includeInBackup: true, merge: 'union-date-mystery', label: { en: 'Entries set aside from the Rosary history', es: 'Entradas apartadas del historial del Rosario' } },

    // Rosary history
    { key: 'rosary_prayer_history', group: 'rosary', kind: 'json', includeInBackup: true, merge: 'union-date-mystery', label: { en: 'Rosary history', es: 'Historial del Rosario' } },
    { key: 'rosary_start_date', group: 'rosary', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Rosary start date', es: 'Fecha de inicio del Rosario' } },
    { key: INTENTIONS_KEY, group: 'rosary', kind: 'json', includeInBackup: true, merge: 'union-id', label: { en: 'Your intentions', es: 'Tus intenciones' } },
    { key: 'rosary_last_completed', group: 'rosary', kind: 'text', includeInBackup: true, merge: 'later-date', label: { en: 'Last completed Rosary', es: 'Último Rosario completado' } },

    // Rosary and app preferences
    { key: 'rosary_settings', group: 'settings', kind: 'json', includeInBackup: true, merge: 'settings', label: { en: 'App settings', es: 'Configuración de la app' } },
    { key: 'rosary_language', group: 'settings', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Language', es: 'Idioma' } },
    { key: 'announce_fruit_in_decades', group: 'settings', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Announce the fruit during decades', es: 'Anunciar el fruto durante las decenas' } },
    { key: 'rosary_highlight_preference', group: 'settings', kind: 'json', includeInBackup: true, merge: 'settings', label: { en: 'Text highlighting', es: 'Resaltado del texto' } },
    { key: 'rosary_reminder_enabled', group: 'settings', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Daily Rosary reminder', es: 'Recordatorio diario del Rosario' } },

    // Rosary in progress
    { key: 'rosary_prayer_progress', group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Rosary in progress (older format)', es: 'Rosario en curso (formato anterior)' } },
    { key: /^rosary_prayer_progress_(joyful|sorrowful|glorious|luminous)$/, group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Rosary in progress', es: 'Rosario en curso' } },
    { key: PROGRESS_ARCHIVE_KEY, group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Unfinished Rosary from an earlier day', es: 'Rosario sin terminar de un día anterior' } },
    { key: 'rosary_session', group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Current prayer session', es: 'Sesión de oración actual' } },
    { key: 'last_active_mystery', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Last selected mystery', es: 'Último misterio seleccionado' } },
    { key: 'last_active_date', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Date of the last selected mystery', es: 'Fecha del último misterio seleccionado' } },
    { key: 'continuous_mode_active', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Continuous mode', es: 'Modo continuo' } },

    // Sacred Prayers
    { key: 'sacred_prayer_history', group: 'sacred', kind: 'json', includeInBackup: true, merge: 'union-date', label: { en: 'Sacred Prayers history', es: 'Historial de Oraciones Sagradas' } },
    { key: 'sacred_start_date', group: 'sacred', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Sacred Prayers start date', es: 'Fecha de inicio de Oraciones Sagradas' } },
    { key: 'sacred_last_completed', group: 'sacred', kind: 'text', includeInBackup: true, merge: 'later-date', label: { en: 'Last completed Sacred Prayers', es: 'Últimas Oraciones Sagradas completadas' } },
    { key: 'rosary_prayer_progress_sacred_prayers', group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Sacred Prayers in progress', es: 'Oraciones Sagradas en curso' } },

    // Bible in a Year
    { key: 'bible_start_date', group: 'bible', kind: 'text', includeInBackup: true, merge: 'bible-journey', label: { en: 'Bible start date', es: 'Fecha de inicio de la Biblia' } },
    { key: 'bible_completed_days', group: 'bible', kind: 'json', includeInBackup: true, merge: 'bible-journey', label: { en: 'Completed Bible days', es: 'Días de la Biblia completados' } },
    { key: 'bible_completed_chapters', group: 'bible', kind: 'json', includeInBackup: true, merge: 'bible-journey', label: { en: 'Completed Bible chapters', es: 'Capítulos de la Biblia completados' } },
    { key: 'bible_plan', group: 'bible', kind: 'text', includeInBackup: true, merge: 'bible-journey', label: { en: 'Plan of the Bible in a Year', es: 'Plan de la Biblia en un Año' } },
    { key: CATCH_UP_KEY, group: 'bible', kind: 'json', includeInBackup: true, merge: 'bible-journey', label: { en: 'Bible in a Year: go on with today', es: 'Biblia en un Año: seguir con hoy' } },
    { key: 'bible_completion_history', group: 'bible', kind: 'json', includeInBackup: true, merge: 'union-bible-history', label: { en: 'Finished Bible journeys', es: 'Recorridos bíblicos terminados' } },
    { key: JOURNEY_ARCHIVE_KEY, group: 'bible', kind: 'json', includeInBackup: true, merge: 'union-journeys', label: { en: 'Past Bible journeys', es: 'Recorridos bíblicos anteriores' } },
    { key: 'bible_backup_days', group: 'bible', kind: 'json', includeInBackup: true, merge: 'keep-device', label: { en: 'Bible days before the last reset', es: 'Días de la Biblia antes del último reinicio' } },
    { key: 'bible_backup_chapters', group: 'bible', kind: 'json', includeInBackup: true, merge: 'keep-device', label: { en: 'Bible chapters before the last reset', es: 'Capítulos de la Biblia antes del último reinicio' } },
    { key: 'bible_backup_start_date', group: 'bible', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Bible start date before the last reset', es: 'Fecha de inicio de la Biblia antes del último reinicio' } },
    { key: 'bible_backup_plan', group: 'bible', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Bible plan before the last reset', es: 'Plan de la Biblia antes del último reinicio' } },
    { key: 'bible_backup_timestamp', group: 'bible', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Time of the last Bible reset', es: 'Momento del último reinicio de la Biblia' } },
    { key: 'bible_chapter_chunk_progress', group: 'progress', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Bible chapter in progress', es: 'Capítulo de la Biblia en curso' } },

    // Daily Readings
    { key: /^dailyReadings_completed_\d{4}-\d{2}-\d{2}$/, group: 'readings', kind: 'json', includeInBackup: true, merge: 'union-values', label: { en: 'Completed readings of a day', es: 'Lecturas completadas de un día' } },
    { key: 'dailyReadings_history', group: 'readings', kind: 'json', includeInBackup: true, merge: 'union-values', label: { en: 'Daily Readings history', es: 'Historial de Lecturas Diarias' } },
    { key: /^dailyReadings_chunk_progress_\d{4}-\d{2}-\d{2}_.+$/, group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Daily reading in progress', es: 'Lectura diaria en curso' } },

    // Can be asked for again at any time, so it does not belong in a backup.
    { key: LITURGICAL_DAY_KEY, group: 'readings', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Today in the Church', es: 'Hoy en la Iglesia' } },

    // AI: saved items and preferences
    { key: 'ai_saved_reflections', group: 'ai', kind: 'json', includeInBackup: true, merge: 'union-id', label: { en: 'Saved reflections', es: 'Reflexiones guardadas' } },
    { key: 'sermonAI_saved_sermons', group: 'ai', kind: 'json', includeInBackup: true, merge: 'union-id', label: { en: 'Saved inspirations', es: 'Inspiraciones guardadas' } },
    { key: 'rosary_ai_settings', group: 'ai', kind: 'json', includeInBackup: true, merge: 'settings', label: { en: 'AI settings', es: 'Configuración de IA' } },
    { key: 'sermonAI_inputMode', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration source type', es: 'Tipo de fuente de la inspiración' } },
    { key: 'sermonAI_selectedReadingIdx', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration: chosen reading', es: 'Inspiración: lectura elegida' } },
    { key: 'sermonAI_selectedStarterId', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration: chosen idea', es: 'Inspiración: idea elegida' } },
    { key: 'sermonAI_customText', group: 'ai', kind: 'text', includeInBackup: true, merge: 'keep-device', label: { en: 'Inspiration: your own text', es: 'Inspiración: tu propio texto' } },
    { key: 'sermonAI_sermonMode', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration style', es: 'Estilo de la inspiración' } },
    { key: 'sermonAI_sermonLength', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration length', es: 'Duración de la inspiración' } },
    { key: 'sermonAI_sermonTone', group: 'ai', kind: 'text', includeInBackup: true, merge: 'settings', label: { en: 'Inspiration tone', es: 'Tono de la inspiración' } },

    // AI drafts
    { key: 'sermonAI_lastOutput', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Latest inspiration (draft)', es: 'Última inspiración (borrador)' } },
    { key: 'sermonAI_lastOutput_translated', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Latest inspiration, translated (draft)', es: 'Última inspiración, traducida (borrador)' } },
    { key: 'sermonAI_lastOutput_originLang', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Language of the latest inspiration', es: 'Idioma de la última inspiración' } },
    { key: 'sermonAI_lastOutput_id', group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Id of the latest inspiration', es: 'Identificador de la última inspiración' } },
    { key: /^sermonAI_chunk_progress_.+$/, group: 'progress', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Inspiration listening position', es: 'Posición de escucha de la inspiración' } },

    // Leftovers from older versions. Never delete them silently.
    { key: 'app_settings', group: 'settings', kind: 'json', includeInBackup: false, merge: 'none', label: { en: 'Older settings', es: 'Configuración anterior' } },
    // 'false' brings back the player of before Phase 2.1. It goes away with that player in Phase 7.3.
    { key: 'prayer_engine_v2', group: 'settings', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'New prayer player (testing)', es: 'Nuevo reproductor de oraciones (pruebas)' } },
    { key: 'debug_base_opacity', group: 'settings', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Image dimming, main (testing)', es: 'Atenuación de la imagen, principal (pruebas)' } },
    { key: 'debug_secondary_opacity', group: 'settings', kind: 'text', includeInBackup: false, merge: 'none', label: { en: 'Image dimming, second (testing)', es: 'Atenuación de la imagen, secundaria (pruebas)' } },
];

/** The registry entry a stored key belongs to, if there is one. */
export function findKeyEntry(key: string): KeyEntry | undefined {
    return KEY_REGISTRY.find((entry) => (typeof entry.key === 'string' ? entry.key === key : entry.key.test(key)));
}

export function isKnownKey(key: string): boolean {
    return findKeyEntry(key) !== undefined;
}

/** The keys of one group that are in storage now. */
export function keysForGroup(group: KeyGroup, storedKeys: string[] = Object.keys(localStorage)): string[] {
    return storedKeys.filter((key) => findKeyEntry(key)?.group === group);
}

/** The keys that belong in a backup file and are in storage now. */
export function backupKeys(storedKeys: string[] = Object.keys(localStorage)): string[] {
    return storedKeys.filter((key) => findKeyEntry(key)?.includeInBackup === true);
}
