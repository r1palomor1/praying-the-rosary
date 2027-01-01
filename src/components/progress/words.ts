/** What the parts of the Progress page say. */
import type { Language, MysterySetType } from '../../types';
import { parseLocalDate } from '../../utils/dates';

/** In the order of the legend. */
export const MYSTERY_ORDER: readonly MysterySetType[] = ['joyful', 'luminous', 'sorrowful', 'glorious'];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A date as it is written on a line of its own, beginning with a capital. */
export const dateText = (day: string, language: Language, format: Intl.DateTimeFormatOptions): string =>
    capital(new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', format).format(parseLocalDate(day)));

/** `month` is `YYYY-MM`. "March 2027" */
export const monthText = (month: string, language: Language) => dateText(`${month}-01`, language, { month: 'long', year: 'numeric' });

export const rosaries = (count: number, language: Language): string =>
    language === 'es' ? `${count} ${count === 1 ? 'Rosario' : 'Rosarios'}` : `${count} ${count === 1 ? 'Rosary' : 'Rosaries'}`;

export const WORDS = {
    en: {
        faithful: 'Faithful days',
        ofWindow: 'of the last 30 days',
        inARow: (days: number) => `${days} days in a row`,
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
        untilDay: (day: string, count: number) => `By ${day}: ${count}`,
        wholeYear: (year: number, count: number) => `In all of ${year}: ${count}`,
        firstYear: 'Your first year',
        goal: (days: number, goal: number, percent: number) => `Goal: ${days} of ${goal} days · ${percent}%`,
    },
    es: {
        faithful: 'Días fieles',
        ofWindow: 'de los últimos 30 días',
        inARow: (days: number) => `${days} días seguidos`,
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
        untilDay: (day: string, count: number) => `Hasta el ${day}: ${count}`,
        wholeYear: (year: number, count: number) => `En todo ${year}: ${count}`,
        firstYear: 'Tu primer año',
        goal: (days: number, goal: number, percent: number) => `Meta: ${days} de ${goal} días · ${percent}%`,
    },
};
