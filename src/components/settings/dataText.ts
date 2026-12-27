/** Numbers and dates of stored data in words, the same in every data window. */
import type { DataCounts } from '../../data-safety/counts';
import type { SectionId } from '../../data-safety/mergeBackup';
import { parseLocalDate } from '../../utils/dates';

export type Language = 'en' | 'es';

/** One of it, and more of it. */
const NAMES: Record<Language, Record<SectionId | 'intentions', [string, string]>> = {
    en: {
        rosary: ['Rosary', 'Rosaries'],
        intentions: ['intention', 'intentions'],
        sacred: ['day of Sacred Prayers', 'days of Sacred Prayers'],
        bible: ['Bible day', 'Bible days'],
        readings: ['day of Daily Readings', 'days of Daily Readings'],
        ai: ['saved reflection or inspiration', 'saved reflections and inspirations'],
        settings: ['setting', 'settings'],
    },
    es: {
        rosary: ['Rosario', 'Rosarios'],
        intentions: ['intención', 'intenciones'],
        sacred: ['día de Oraciones Sagradas', 'días de Oraciones Sagradas'],
        bible: ['día de la Biblia', 'días de la Biblia'],
        readings: ['día de Lecturas Diarias', 'días de Lecturas Diarias'],
        ai: ['reflexión o inspiración guardada', 'reflexiones e inspiraciones guardadas'],
        settings: ['ajuste', 'ajustes'],
    },
};

/** "1 Rosary", "12 Rosaries". */
export const amount = (section: SectionId | 'intentions', count: number, language: Language) => `${count} ${NAMES[language][section][count === 1 ? 0 : 1]}`;

/** "400 Rosaries · 120 days of Sacred Prayers · …" */
export const describeCounts = (counts: DataCounts, language: Language) =>
    [
        amount('rosary', counts.rosary, language),
        amount('sacred', counts.sacred, language),
        amount('bible', counts.bibleDays, language),
        amount('ai', counts.reflections, language),
    ].join(' · ');

const locale = (language: Language) => (language === 'es' ? 'es-ES' : 'en-US');

/** A calendar day, such as "Sep 24, 2026". */
export const dayText = (iso: string, language: Language) =>
    parseLocalDate(iso).toLocaleDateString(locale(language), { month: 'short', day: 'numeric', year: 'numeric' });

/** A moment, such as "Sep 24, 2026, 7:15 PM". Empty when it is not a date. */
export function momentText(moment: string | number, language: Language): string {
    const date = new Date(moment);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString(locale(language), { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "Started Sep 24, 2026 · 90 days" */
export function journeyText(journey: { startDate: string; days: number }, language: Language): string {
    const days = language === 'es' ? (journey.days === 1 ? '1 día' : `${journey.days} días`) : journey.days === 1 ? '1 day' : `${journey.days} days`;
    if (!journey.startDate) return language === 'es' ? `Sin fecha de inicio · ${days}` : `No start date · ${days}`;
    return `${language === 'es' ? 'Iniciado el' : 'Started'} ${dayText(journey.startDate, language)} · ${days}`;
}

export const PAST_JOURNEYS_PLACE = {
    en: 'Settings → Data Management → Past journeys',
    es: 'Configuración → Gestión de Datos → Recorridos anteriores',
};
