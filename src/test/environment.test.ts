import { describe, expect, it } from 'vitest';
import { savePrayerCompletion, getPrayerHistory } from '../utils/prayerHistory';

/** Hours ahead of UTC in January, so daylight saving cannot change the answer. */
const winterOffsets: Record<string, number> = {
    'America/Chicago': -6,
    'Europe/Madrid': 1,
    'Asia/Tokyo': 9,
};

describe('test environment', () => {
    it('really runs in the time zone the project asks for', () => {
        const zone = process.env.TZ ?? '';
        expect(Object.keys(winterOffsets)).toContain(zone);
        expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
        expect(-new Date(2026, 0, 15).getTimezoneOffset() / 60).toBe(winterOffsets[zone]);
    });

    it('starts every test with empty storage (first of a pair)', () => {
        expect(localStorage.length).toBe(0);
        savePrayerCompletion('joyful');
        expect(getPrayerHistory()).toHaveLength(1);
        expect(Object.keys(localStorage)).toEqual(['rosary_prayer_history']);
    });

    it('starts every test with empty storage (second of a pair)', () => {
        expect(localStorage.length).toBe(0);
    });

    it('blocks real network calls', () => {
        expect(() => fetch('https://praying-the-rosary.vercel.app/api/liturgy')).toThrow(/Blocked network call/);
    });

    it('stubs speech', () => {
        expect(window.speechSynthesis.getVoices().map(({ lang }) => lang)).toEqual(['en-US', 'en-US', 'es-ES', 'es-ES']);
        expect(new SpeechSynthesisUtterance('Ave').text).toBe('Ave');
    });
});
