/** What the parts of the Progress page say. */
import type { Language, MysterySetType } from '../../types';
import { parseLocalDate } from '../../utils/dates';

/** In the order of the legend. */
export const MYSTERY_ORDER: readonly MysterySetType[] = ['joyful', 'luminous', 'sorrowful', 'glorious'];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const format = (day: string, language: Language, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', options).format(parseLocalDate(day));

/** A date as it is written on a line of its own, beginning with a capital. */
export const dateText = (day: string, language: Language, options: Intl.DateTimeFormatOptions): string =>
    capital(format(day, language, options));

/** `month` is `YYYY-MM`. "March 2027" */
export const monthText = (month: string, language: Language) => dateText(`${month}-01`, language, { month: 'long', year: 'numeric' });

/** "December 6, 2025", inside a sentence. */
export const longDate = (day: string, language: Language) => format(day, language, { dateStyle: 'long' });

/** "December 6", inside a sentence. */
export const monthAndDay = (day: string, language: Language) => format(day, language, { month: 'long', day: 'numeric' });

export const rosaries = (count: number, language: Language): string =>
    language === 'es' ? `${count} ${count === 1 ? 'Rosario' : 'Rosarios'}` : `${count} ${count === 1 ? 'Rosary' : 'Rosaries'}`;

export const WORDS = {
    en: {
        lastThirty: 'Last 30 days',
        prayedOn: (days: number) => `Prayed on ${days} of these 30 days.`,
        inARow: (days: number, since: string) => `${days} days in a row, since ${since}`,
        prayed: (count: number) => `You have prayed ${rosaries(count, 'en')}.`,
        nextOne: 'Today is a good day for the next one.',
        firstOne: 'Today is a good day for the first one.',

        lastSeven: 'Last 7 days',
        rosary: 'Rosary', bible: 'Bible', readings: 'Readings',
        done: 'done', open: 'open', today: 'today',
        waiting: (days: number) => (days === 1 ? 'One day of the Bible is waiting, with no hurry.' : `${days} days of the Bible are waiting, with no hurry.`),
        readDay: (day: number) => `Read day ${day}`,

        weekdays: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
        previousMonth: 'Previous month', nextMonth: 'Next month',
        set: { joyful: 'Joyful Mysteries', luminous: 'Luminous Mysteries', sorrowful: 'Sorrowful Mysteries', glorious: 'Glorious Mysteries' },
        short: { joyful: 'Joyful', luminous: 'Luminous', sorrowful: 'Sorrowful', glorious: 'Glorious' },
        noRosary: 'no Rosary',
        readingsRead: 'Daily Readings read',
        monthLeft: (days: number) => (days === 0 ? 'Last day of the month' : days === 1 ? '1 day left in the month' : `${days} days left in the month`),

        year: 'Your year', previousYear: 'Previous year', nextYear: 'Next year',
        yearLeft: (days: number) => (days === 0 ? 'Last day of the year' : days === 1 ? '1 day left in the year' : `${days} days left in the year`),
        longest: (days: number) => `Longest streak: ${days} ${days === 1 ? 'day' : 'days'}`,
        lastYear: (year: number, count: number) => `Last year, ${year}: ${count}`,
        yearBefore: (year: number, count: number) => `The year before, ${year}: ${count}`,
        sameMonth: (month: string, count: number) => `${month} last year: ${count}`,
        firstYear: 'Your first year',
        goal: (days: number, goal: number, percent: number) => `Goal: ${days} of ${goal} days · ${percent}%`,
    },
    es: {
        lastThirty: 'Últimos 30 días',
        prayedOn: (days: number) => `Rezaste en ${days} de estos 30 días.`,
        inARow: (days: number, since: string) => `${days} días seguidos, desde el ${since}`,
        prayed: (count: number) => `Has rezado ${rosaries(count, 'es')}.`,
        nextOne: 'Hoy es un buen día para el próximo.',
        firstOne: 'Hoy es un buen día para el primero.',

        lastSeven: 'Últimos 7 días',
        rosary: 'Rosario', bible: 'Biblia', readings: 'Lecturas',
        done: 'hecho', open: 'abierto', today: 'hoy',
        waiting: (days: number) => (days === 1 ? 'Un día de la Biblia te espera, sin prisa.' : `${days} días de la Biblia te esperan, sin prisa.`),
        readDay: (day: number) => `Leer el día ${day}`,

        weekdays: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
        previousMonth: 'Mes anterior', nextMonth: 'Mes siguiente',
        set: { joyful: 'Misterios Gozosos', luminous: 'Misterios Luminosos', sorrowful: 'Misterios Dolorosos', glorious: 'Misterios Gloriosos' },
        short: { joyful: 'Gozosos', luminous: 'Luminosos', sorrowful: 'Dolorosos', glorious: 'Gloriosos' },
        noRosary: 'sin Rosario',
        readingsRead: 'Lecturas Diarias leídas',
        monthLeft: (days: number) => (days === 0 ? 'Último día del mes' : days === 1 ? 'Queda 1 día del mes' : `Quedan ${days} días del mes`),

        year: 'Tu año', previousYear: 'Año anterior', nextYear: 'Año siguiente',
        yearLeft: (days: number) => (days === 0 ? 'Último día del año' : days === 1 ? 'Queda 1 día del año' : `Quedan ${days} días del año`),
        longest: (days: number) => `Racha más larga: ${days} ${days === 1 ? 'día' : 'días'}`,
        lastYear: (year: number, count: number) => `El año pasado, ${year}: ${count}`,
        yearBefore: (year: number, count: number) => `El año anterior, ${year}: ${count}`,
        sameMonth: (month: string, count: number) => `${month} del año pasado: ${count}`,
        firstYear: 'Tu primer año',
        goal: (days: number, goal: number, percent: number) => `Meta: ${days} de ${goal} días · ${percent}%`,
    },
};
