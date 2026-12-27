/** What the app knows about its pictures: where the painting lies in each file, and what is on it. */
import type { Language } from '../types';

/** A single file, or the same picture in three sizes. */
export type Picture = string | { sm: string; md: string; lg: string };

export interface Artwork {
    /**
     * Where the painting itself lies in the file, in percent: left, top, right, bottom. Around it are white or
     * black walls, and in most mysteries a painted title, which is only in English.
     */
    window: readonly [left: number, top: number, right: number, bottom: number];
    /** How far down the main face is, in percent of the file. */
    face?: number;
    about: Record<Language, string>;
}

const ARTWORK: Record<string, Artwork> = {
    annunciation: {
        window: [12, 2, 88, 97.5], face: 52,
        about: { en: 'Stained glass: the angel Gabriel kneels before Mary with a lily, and a dove shines above them.', es: 'Vitral: el ángel Gabriel se arrodilla ante María con un lirio, y una paloma brilla sobre ellos.' },
    },
    visitation: {
        window: [17, 0, 82.5, 93], face: 35,
        about: { en: 'Stained glass: Mary and Elizabeth embrace.', es: 'Vitral: María e Isabel se abrazan.' },
    },
    nativity: {
        window: [16, 15, 84, 88], face: 44,
        about: { en: 'Stained glass: Mary and Joseph beside the newborn Jesus in the manger, under a bright star.', es: 'Vitral: María y José junto a Jesús recién nacido en el pesebre, bajo una estrella brillante.' },
    },
    presentation: {
        window: [19, 0, 81, 80], face: 30,
        about: { en: 'Stained glass: in the Temple, Mary holds the child Jesus before Simeon, with Joseph beside her.', es: 'Vitral: en el Templo, María sostiene al niño Jesús ante Simeón, con José a su lado.' },
    },
    'finding-temple': {
        window: [3, 2, 97, 82], face: 46,
        about: { en: 'Stained glass: the boy Jesus stands among the teachers in the Temple, where Mary and Joseph find him.', es: 'Vitral: el niño Jesús está de pie entre los maestros del Templo, donde María y José lo encuentran.' },
    },
    baptism: {
        window: [22.5, 0, 77.5, 93.5], face: 27,
        about: { en: 'Stained glass: John baptizes Jesus in the Jordan, and the Holy Spirit comes down as a dove.', es: 'Vitral: Juan bautiza a Jesús en el Jordán, y el Espíritu Santo desciende como una paloma.' },
    },
    wedding_cana: {
        window: [25.5, 3, 74.5, 90], face: 37,
        about: { en: 'Stained glass: Jesus at the wedding table in Cana with Mary, and the stone water jars in front.', es: 'Vitral: Jesús en la mesa de la boda de Caná con María, y delante las tinajas de piedra.' },
    },
    proclamation: {
        window: [24.5, 0, 75.5, 94], face: 15,
        about: { en: 'Stained glass: Jesus stands on a hill and teaches a great crowd.', es: 'Vitral: Jesús, de pie en una colina, enseña a una gran multitud.' },
    },
    transfiguration: {
        window: [23.5, 0, 76.5, 91], face: 19,
        about: { en: 'Stained glass: Jesus shines in white between Moses and Elijah, and the disciples kneel below.', es: 'Vitral: Jesús resplandece de blanco entre Moisés y Elías, y los discípulos se arrodillan abajo.' },
    },
    eucharist: {
        window: [7, 0.5, 93.5, 91], face: 37,
        about: { en: 'Stained glass: Jesus at the table of the Last Supper with the apostles, with bread and wine.', es: 'Vitral: Jesús en la mesa de la Última Cena con los apóstoles, con pan y vino.' },
    },
    agony_garden: {
        window: [12, 0, 87.5, 89.5], face: 33,
        about: { en: 'Stained glass: Jesus prays on his knees at night, an angel holds a chalice, and the disciples sleep.', es: 'Vitral: Jesús ora de rodillas en la noche, un ángel sostiene un cáliz y los discípulos duermen.' },
    },
    scourging: {
        window: [14.5, 0, 85.5, 94], face: 32,
        about: { en: 'Stained glass: Jesus is bound to the pillar between two soldiers with whips.', es: 'Vitral: Jesús está atado a la columna entre dos soldados con látigos.' },
    },
    crowning_with_thorns: {
        window: [23, 0.5, 77, 90.8], face: 30,
        about: { en: 'Stained glass: Jesus sits bound, in a red robe and with the crown of thorns, between two soldiers.', es: 'Vitral: Jesús está sentado y atado, con un manto rojo y la corona de espinas, entre dos soldados.' },
    },
    carrying_cross: {
        window: [21.5, 1.5, 78, 90], face: 26,
        about: { en: 'Stained glass: Jesus carries the cross, surrounded by soldiers.', es: 'Vitral: Jesús lleva la cruz, rodeado de soldados.' },
    },
    crucifixion: {
        window: [25, 0, 73.5, 90.8], face: 21,
        about: { en: 'Stained glass: Jesus on the cross, with Mary and John standing below.', es: 'Vitral: Jesús en la cruz, con María y Juan de pie abajo.' },
    },
    resurrection: {
        window: [12, 1, 89, 91], face: 27,
        about: { en: 'Stained glass: the risen Jesus stands above the open tomb with a banner, and the guards lie on the ground.', es: 'Vitral: Jesús resucitado se alza sobre el sepulcro abierto con un estandarte, y los guardias yacen en el suelo.' },
    },
    ascension: {
        window: [17.5, 0, 82, 91], face: 10,
        about: { en: 'Stained glass: Jesus rises to heaven in a circle of light, and the apostles look up.', es: 'Vitral: Jesús sube al cielo en un círculo de luz, y los apóstoles miran hacia arriba.' },
    },
    pentecost: {
        window: [18, 0, 82, 92], face: 50,
        about: { en: 'Stained glass: the dove of the Holy Spirit shines above Mary and the apostles in prayer.', es: 'Vitral: la paloma del Espíritu Santo brilla sobre María y los apóstoles en oración.' },
    },
    assumption: {
        window: [15.5, 0.5, 84.5, 92.8], face: 24,
        about: { en: 'Stained glass: Mary is taken up to heaven among angels, above her empty tomb and the apostles.', es: 'Vitral: María es llevada al cielo entre ángeles, sobre su sepulcro vacío y los apóstoles.' },
    },
    coronation: {
        window: [14, 0, 86, 90.5], face: 38,
        about: { en: 'Stained glass: Mary is crowned in heaven among angels, below the dove of the Holy Spirit.', es: 'Vitral: María es coronada en el cielo entre ángeles, bajo la paloma del Espíritu Santo.' },
    },
    'intro-prayers': {
        window: [8, 0, 92, 100],
        about: { en: 'Jesus with open arms, and Mary before him with her hands held out.', es: 'Jesús con los brazos abiertos, y María delante de él con las manos extendidas.' },
    },
    'closing-prayers': {
        window: [10, 3, 90, 95],
        about: { en: 'Jesus walks along the shore toward the rising sun, among doves.', es: 'Jesús camina por la orilla hacia el sol naciente, entre palomas.' },
    },
};

/** Behind the prayers after the five mysteries. */
export const CLOSING_PICTURE = '/images/closing-prayers.webp';

export const fileOf = (picture: Picture) => (typeof picture === 'string' ? picture : picture.md);

const WHOLE_FILE: Artwork = { window: [0, 0, 100, 100], about: { en: '', es: '' } };

export function artworkOf(picture: Picture): Artwork {
    const name = fileOf(picture).split('/').pop()!.replace(/(-(sm|md|lg))?\.\w+$/, '');
    return ARTWORK[name] ?? WHOLE_FILE;
}
