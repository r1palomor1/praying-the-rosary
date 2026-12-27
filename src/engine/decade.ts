/** Where the five decades lie among the steps of the Rosary, and where a prayer lies on the string of beads. */
import type { Language } from '../types';
import type { PrayerStep } from '../utils/prayerFlowEngine';

const FIRST_DECADE = 6;
/** The announcement, the Our Father, ten Hail Marys, the Glory Be and two short prayers. */
const STEPS_IN_DECADE = 15;

/** The Our Father, ten Hail Marys and the Glory Be. */
export const BEADS = 12;
export const LAST_BEAD = BEADS - 1;

/** The announcement of this mystery. */
export const stepOfDecade = (decade: number) => FIRST_DECADE + (decade - 1) * STEPS_IN_DECADE;

export const stepOfBead = (decade: number, bead: number) => stepOfDecade(decade) + 1 + bead;

/** 0 is the Our Father, 1 to 10 are the Hail Marys, and 11 is the bead of all that follows them. -1: the decade is only announced. */
export function beadOf({ type, hailMaryNumber }: Pick<PrayerStep, 'type' | 'hailMaryNumber'>): number {
    if (type === 'decade_announcement') return -1;
    if (type === 'decade_our_father') return 0;
    return hailMaryNumber ?? LAST_BEAD;
}

const COUNT = {
    en: (hailMary: number) => `Hail Mary ${hailMary} of 10`,
    es: (hailMary: number) => `Ave María ${hailMary} de 10`,
};

/** "Hail Mary 4 of 10", or the name of the prayer. Only shown, never said. */
export const prayerCount = ({ hailMaryNumber, title }: Pick<PrayerStep, 'hailMaryNumber' | 'title'>, language: Language) =>
    hailMaryNumber ? COUNT[language](hailMaryNumber) : title ?? '';
