import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { CLOSING_PICTURE, artworkOf, type Picture } from './artwork';
import { mysterySets } from './mysteries';

const mysteries = mysterySets.flatMap(({ mysteries }) => mysteries.map(({ imageUrl }) => imageUrl as Picture));
const around = [0, 90].map((step) => {
    const engine = new PrayerFlowEngine('glorious', 'en');
    engine.jumpToStep(step);
    return engine.getCurrentStep().imageUrl as Picture;
});

describe('the pictures', () => {
    it('are the 20 mysteries, and the ones before and after them', () => {
        expect(new Set(mysteries.map((picture) => (picture as { lg: string }).lg)).size).toBe(20);
        expect(around[1]).toBe(CLOSING_PICTURE);
    });

    it('are all described in both languages, each in its own words', () => {
        const about = [...mysteries, ...around].map((picture) => artworkOf(picture).about);
        for (const { en, es } of about) {
            expect(en).toMatch(/^[A-Z].{15,120}\.$/);
            expect(es).toMatch(/^[A-Z].{15,130}\.$/);
        }
        expect(new Set(about.map(({ en }) => en)).size).toBe(22);
        expect(new Set(about.map(({ es }) => es)).size).toBe(22);
    });

    it('have a painting that lies inside the file, with its face inside the painting', () => {
        for (const picture of [...mysteries, ...around]) {
            const { window: [left, top, right, bottom], face } = artworkOf(picture);
            expect(left).toBeGreaterThanOrEqual(0);
            expect(right).toBeGreaterThan(left + 40);
            expect(right).toBeLessThanOrEqual(100);
            expect(bottom).toBeGreaterThan(top + 60);
            expect(bottom).toBeLessThanOrEqual(100);
            if (face !== undefined) {
                expect(face).toBeGreaterThan(top);
                expect(face).toBeLessThan((top + bottom) / 1.5);
            }
        }
    });

    it('exist in every size', () => {
        for (const picture of [...mysteries, ...around]) {
            for (const file of typeof picture === 'string' ? [picture] : Object.values(picture)) expect(existsSync(join('public', file)), file).toBe(true);
        }
    });
});
