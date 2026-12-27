import { stepOfDecade } from '../engine/decade';
import type { Language, MysterySetType } from '../types';

const ADJECTIVES: Record<Language, Record<MysterySetType, string>> = {
    en: { joyful: 'Joyful', luminous: 'Luminous', sorrowful: 'Sorrowful', glorious: 'Glorious' },
    es: { joyful: 'Gozoso', luminous: 'Luminoso', sorrowful: 'Doloroso', glorious: 'Glorioso' },
};
const ORDINALS: Record<Language, string[]> = {
    en: ['1st', '2nd', '3rd', '4th', '5th'],
    es: ['1.er', '2.º', '3.er', '4.º', '5.º'],
};
const DECADES: Record<Language, string[]> = {
    en: ['first decade', 'second decade', 'third decade', 'fourth decade', 'fifth decade'],
    es: ['primera decena', 'segunda decena', 'tercera decena', 'cuarta decena', 'quinta decena'],
};

/** "3rd Glorious Mystery" */
export function numberedMystery(mysteryType: MysterySetType, number: number, language: Language): string {
    const ordinal = ORDINALS[language][number - 1];
    const adjective = ADJECTIVES[language][mysteryType];
    return language === 'en' ? `${ordinal} ${adjective} Mystery` : `${ordinal} Misterio ${adjective}`;
}

const AROUND_THE_DECADES: Record<Language, { before: string; after: string }> = {
    en: { before: 'Opening prayers', after: 'Closing prayers' },
    es: { before: 'Oraciones iniciales', after: 'Oraciones finales' },
};

/** "3rd Glorious Mystery", or whether it is before or after the five mysteries. */
export function placeInRosary(mysteryType: MysterySetType, stepIndex: number, decade: number | undefined, language: Language): string {
    if (decade) return numberedMystery(mysteryType, decade, language);
    return AROUND_THE_DECADES[language][stepIndex < stepOfDecade(1) ? 'before' : 'after'];
}

/** "third decade" */
export const numberedDecade = (number: number, language: Language) => DECADES[language][number - 1];
