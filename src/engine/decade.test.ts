import { describe, expect, it } from 'vitest';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { BEADS, LAST_BEAD, beadOf, prayerCount, stepOfBead, stepOfDecade } from './decade';

const TYPES = ['joyful', 'luminous', 'sorrowful', 'glorious'] as const;

for (const type of TYPES) for (const language of ['en', 'es'] as const) {
    describe(`the beads of the ${type} mysteries, ${language}`, () => {
        const engine = new PrayerFlowEngine(type, language);
        const at = (step: number) => {
            engine.jumpToStep(step);
            return engine.getCurrentStep();
        };

        it('lie where the prayers are', () => {
            expect(engine.getTotalSteps()).toBe(92);
            for (let decade = 1; decade <= 5; decade++) {
                expect(at(stepOfDecade(decade))).toMatchObject({ type: 'decade_announcement', decadeNumber: decade });
                expect(at(stepOfBead(decade, 0))).toMatchObject({ type: 'decade_our_father', decadeNumber: decade });
                for (let hailMary = 1; hailMary <= 10; hailMary++) expect(at(stepOfBead(decade, hailMary))).toMatchObject({ hailMaryNumber: hailMary, decadeNumber: decade });
                expect(at(stepOfBead(decade, LAST_BEAD))).toMatchObject({ type: 'decade_glory_be', decadeNumber: decade });
            }
        });

        it('go forward through the decade, and no prayer is without one', () => {
            const beads = Array.from({ length: 15 }, (_, i) => beadOf(at(stepOfDecade(3) + i)));
            expect(beads).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, LAST_BEAD, LAST_BEAD, LAST_BEAD]);
            expect(LAST_BEAD).toBe(BEADS - 1);
        });

        it('say in words where the prayer is', () => {
            expect(prayerCount(at(stepOfBead(2, 4)), language)).toBe(language === 'en' ? 'Hail Mary 4 of 10' : 'Ave María 4 de 10');
            expect(prayerCount(at(stepOfBead(2, 0)), language)).toBe(language === 'en' ? 'Our Father' : 'Padre Nuestro');
        });
    });
}
