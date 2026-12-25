import type { ClosingPrayers, Prayer, PrayerSequence } from '../types';
import { prayerData, type FixedPrayers } from './prayerData';

/** The Prayers tab shows the prayers of the guided Rosary. Their words are only in `prayerData.ts`. */
const words = (read: (prayers: FixedPrayers) => string): Prayer['text'] => ({
    en: read(prayerData.en.fixed_prayers),
    es: read(prayerData.es.fixed_prayers),
});

/** One line for each call. A longer answer is on its own line, which begins with a space. An empty line divides the parts. */
const litany = ({ litany_of_loreto: { initial_petitions, trinity_invocations, mary_invocations, agnus_dei, closing } }: FixedPrayers) => [
    ...[initial_petitions, trinity_invocations].map((rows) => rows.map(({ call, response }) => `${call}\n ${response}`)),
    mary_invocations.map(({ call, response }) => `${call} ${response}`),
    agnus_dei.map(({ call, response }) => `${call}\n ${response}`),
    closing.map(({ call, response }) => `${call}\n ${response}`),
].map((rows) => rows.join('\n')).join('\n\n');

export const prayers: {
    sequence: PrayerSequence;
    closing: ClosingPrayers;
    opening: {
        signOfTheCross: Prayer;
        apostlesCreed: Prayer;
    };
} = {
    opening: {
        signOfTheCross: {
            name: { en: 'Sign of the Cross', es: 'Señal de la Cruz' },
            text: words((p) => p.sign_of_cross_end),
        },
        apostlesCreed: {
            name: { en: "Apostles' Creed", es: 'Credo de los Apóstoles' },
            text: words((p) => p.apostles_creed),
        },
    },
    sequence: {
        ourFather: {
            name: { en: 'Our Father', es: 'Padre Nuestro' },
            text: words((p) => p.decade_our_father),
        },
        hailMary: {
            name: { en: 'Hail Mary', es: 'Ave María' },
            text: words((p) => p.decade_hail_mary),
        },
        gloryBe: {
            name: { en: 'Glory Be', es: 'Gloria' },
            text: words((p) => p.decade_glory_be),
        },
        oMyJesus: {
            name: { en: 'O My Jesus ( Fatima Prayer )', es: 'Oh Jesús Mío ( Oración de Fátima )' },
            text: words((p) => p.fatima_prayer),
        },
    },
    closing: {
        hailHolyQueen: {
            name: { en: 'Hail Holy Queen', es: 'La Salve' },
            text: words((p) => p.hail_holy_queen),
        },
        litany: {
            name: { en: 'Litany of the Blessed Virgin Mary', es: 'Letanías de la Santísima Virgen María' },
            text: words(litany),
        },
        finalPrayer: {
            name: { en: 'Final Prayer', es: 'Oración Final' },
            text: words((p) => p.final_collect),
        },
        signOfTheCross: {
            name: { en: 'Sign of the Cross', es: 'Señal de la Cruz' },
            text: words((p) => p.sign_of_cross_end),
        },
    },
};
