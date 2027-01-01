/** What "Today in the Church" says. The texts of the seasons and the colours were approved by the owner on January 1, 2027. */
import type { DayRank } from '../../services/churchCalendar';
import type { Language, MysterySetType } from '../../types';
import { SEASON_NAMES } from '../../utils/churchYear';
import type { Season, Vestment } from '../../utils/churchYear';

interface SeasonTexts {
    /** In the wheel, where there is little room. */
    short: string;
    what: string;
    how: string;
}

interface Words {
    title: string;
    close: string;
    today: string;
    month: string;
    view: string;
    colour: Record<Vestment, string>;
    /** What follows the name of the colour. */
    why: Record<Vestment, string>;
    season: Record<Season, SeasonTexts>;
    /** Under the name of the day. Nothing where the name says it already. */
    rank: Partial<Record<DayRank, string>>;
    /** In the list of a month. */
    rankName: Partial<Record<DayRank, string>>;
    span: (from: string, to: string) => [string, string];
    next: string;
    until: (day: string) => string;
    wheel: (season: string) => string;
    what: string;
    how: string;
    also: string;
    alsoThen: string;
    mass: string;
    massThen: string;
    openReadings: string;
    rosaryOn: (weekday: string) => string;
    mysteries: Record<MysterySetType, string>;
    weekdays: readonly string[];
    previousMonth: string;
    nextMonth: string;
    bright: string;
    feastsIn: (month: string) => string;
    saintsIn: (month: string) => string;
    showSaints: string;
    hideSaints: string;
}

export const WORDS: Record<Language, Words> = {
    en: {
        title: 'Today in the Church', close: 'Close', today: 'Today', month: 'Month', view: 'What is shown',
        colour: { white: 'White', green: 'Green', violet: 'Violet', red: 'Red', rose: 'Rose' },
        why: {
            white: 'is for joy and light: Christmas and Easter, Mary, and the saints who were not martyrs.',
            green: 'is for hope and growth, in Ordinary Time.',
            violet: 'is for waiting and turning back to God, in Advent and Lent.',
            red: 'is for the fire of the Holy Spirit, and the blood of Christ and the martyrs.',
            rose: 'is for joy in the middle of waiting, on only two Sundays a year.',
        },
        season: {
            advent: {
                short: 'Advent',
                what: 'Four Sundays of waiting. We prepare for Christmas, and for the day when Jesus comes again.',
                how: 'Each day, make a little room for Him: a short prayer, a kind word, a quiet minute.',
            },
            christmas: {
                short: 'Christmas',
                what: 'God became a child and lives among us. The Church celebrates it for more than one day, until the Baptism of the Lord.',
                how: 'Stay a moment at the manger. Thank Jesus for coming, and share your joy with someone who is alone.',
            },
            ordinary: {
                short: 'Ordinary Time',
                what: '"Ordinary" does not mean unimportant: these are the counted weeks. Sunday by Sunday we follow Jesus: His words, His miracles, His way of loving.',
                how: "Holiness grows in small things. Choose one sentence of today's Gospel and keep it with you.",
            },
            lent: {
                short: 'Lent',
                what: 'Forty days with Jesus in the desert. We turn back to God and prepare for Easter.',
                how: 'Pray a little more, give something up, and help someone in need. Small and faithful is enough.',
            },
            triduum: {
                short: 'Triduum',
                what: 'The three holiest days of the year: the Last Supper, the Cross, and the night of the Resurrection.',
                how: 'Stay with Jesus: on Thursday at His table, on Friday at His Cross, on Saturday in silence.',
            },
            easter: {
                short: 'Easter',
                what: 'Christ is risen! For fifty days, until Pentecost, the Church celebrates as if it were one great Sunday.',
                how: 'Let joy have the last word. Say "Alleluia" today, also on a hard day.',
            },
        },
        rank: {
            solemnity: 'Solemnity: one of the greatest days of the year', feast: 'Feast: a day of joy in the Church', sunday: 'The day of the Lord',
            'holy-week': 'Holy Week begins', triduum: 'One of the three holiest days of the year', memorial: 'Memorial: a day of remembrance in the Church',
        },
        rankName: { solemnity: 'Solemnity', feast: 'Feast', 'holy-week': 'Holy Week', triduum: 'Triduum' },
        span: (from, to) => [from, `to ${to}`],
        next: 'Next:', until: (day) => `until ${day}`,
        wheel: (season) => `The year of the Church as a wheel. This day is in ${season}.`,
        what: 'What this season is', how: 'How to live it',
        also: 'Also today', alsoThen: 'Also on this day',
        mass: 'At Mass today', massThen: 'At Mass on this day', openReadings: 'Open Daily Readings',
        rosaryOn: (weekday) => `The Rosary on ${weekday}`,
        mysteries: { joyful: 'Joyful Mysteries', luminous: 'Luminous Mysteries', sorrowful: 'Sorrowful Mysteries', glorious: 'Glorious Mysteries' },
        weekdays: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
        previousMonth: 'Previous month', nextMonth: 'Next month',
        bright: 'Bright: Sundays and feasts',
        feastsIn: (month) => `Feasts in ${month}`, saintsIn: (month) => `Saints in ${month}`,
        showSaints: 'Show the saints of this month', hideSaints: 'Hide the saints',
    },
    es: {
        title: 'Hoy en la Iglesia', close: 'Cerrar', today: 'Hoy', month: 'Mes', view: 'Qué se muestra',
        colour: { white: 'Blanco', green: 'Verde', violet: 'Morado', red: 'Rojo', rose: 'Rosa' },
        why: {
            white: 'es alegría y luz: la Navidad y la Pascua, María y los santos que no fueron mártires.',
            green: 'es esperanza y crecimiento, en el Tiempo Ordinario.',
            violet: 'es espera y conversión, en Adviento y Cuaresma.',
            red: 'es el fuego del Espíritu Santo y la sangre de Cristo y de los mártires.',
            rose: 'es alegría en medio de la espera, solo dos domingos al año.',
        },
        season: {
            advent: {
                short: 'Adviento',
                what: 'Cuatro domingos de espera. Nos preparamos para la Navidad y para el día en que Jesús vuelva.',
                how: 'Cada día, hazle un poco de lugar: una oración corta, una palabra amable, un minuto de silencio.',
            },
            christmas: {
                short: 'Navidad',
                what: 'Dios se hizo niño y vive entre nosotros. La Iglesia lo celebra más de un día, hasta el Bautismo del Señor.',
                how: 'Quédate un momento junto al pesebre. Da gracias a Jesús por venir y comparte tu alegría con alguien que está solo.',
            },
            ordinary: {
                short: 'Tiempo Ordinario',
                what: '«Ordinario» no quiere decir sin importancia: son las semanas que se cuentan. Domingo a domingo seguimos a Jesús: sus palabras, sus milagros, su manera de amar.',
                how: 'La santidad crece en lo pequeño. Elige una frase del Evangelio de hoy y llévala contigo.',
            },
            lent: {
                short: 'Cuaresma',
                what: 'Cuarenta días con Jesús en el desierto. Volvemos a Dios y nos preparamos para la Pascua.',
                how: 'Reza un poco más, renuncia a algo y ayuda a quien lo necesita. Lo pequeño y fiel es suficiente.',
            },
            triduum: {
                short: 'Triduo',
                what: 'Los tres días más santos del año: la Última Cena, la Cruz y la noche de la Resurrección.',
                how: 'Acompaña a Jesús: el jueves en su mesa, el viernes junto a su Cruz, el sábado en silencio.',
            },
            easter: {
                short: 'Pascua',
                what: '¡Cristo ha resucitado! Durante cincuenta días, hasta Pentecostés, la Iglesia celebra como si fuera un solo gran domingo.',
                how: 'Deja que la alegría tenga la última palabra. Di hoy «Aleluya», también en un día difícil.',
            },
        },
        rank: {
            solemnity: 'Solemnidad: uno de los días más grandes del año', feast: 'Fiesta: un día de alegría en la Iglesia', sunday: 'El día del Señor',
            'holy-week': 'Comienza la Semana Santa', triduum: 'Uno de los tres días más santos del año', memorial: 'Memoria: un día de recuerdo en la Iglesia',
        },
        rankName: { solemnity: 'Solemnidad', feast: 'Fiesta', 'holy-week': 'Semana Santa', triduum: 'Triduo' },
        span: (from, to) => [`del ${from}`, `al ${to}`],
        next: 'Después:', until: (day) => `hasta el ${day}`,
        wheel: (season) => `El año de la Iglesia como una rueda. Este día está en: ${season}.`,
        what: 'Qué es este tiempo', how: 'Cómo vivirlo',
        also: 'También hoy', alsoThen: 'También este día',
        mass: 'En la Misa de hoy', massThen: 'En la Misa de este día', openReadings: 'Abrir Lecturas Diarias',
        rosaryOn: (weekday) => `El Rosario del ${weekday}`,
        mysteries: { joyful: 'Misterios Gozosos', luminous: 'Misterios Luminosos', sorrowful: 'Misterios Dolorosos', glorious: 'Misterios Gloriosos' },
        weekdays: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
        previousMonth: 'Mes anterior', nextMonth: 'Mes siguiente',
        bright: 'Brillante: domingos y fiestas',
        feastsIn: (month) => `Fiestas de ${month}`, saintsIn: (month) => `Santos de ${month}`,
        showSaints: 'Ver los santos de este mes', hideSaints: 'Ocultar los santos',
    },
};

/** At the top of Home, Spanish has the short names of the two great feasts. */
export const seasonOnHome = (season: Season, language: Language): string =>
    (language === 'es' && (season === 'christmas' || season === 'easter') ? WORDS.es.season[season].short : SEASON_NAMES[language][season]);
