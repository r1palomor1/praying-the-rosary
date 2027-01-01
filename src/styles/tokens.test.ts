import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tokens = readFileSync('src/styles/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The names set by the rules with exactly this selector. */
function namesIn(selector: string): Record<string, string> {
    const names: Record<string, string> = {};
    for (const [, selectors, body] of tokens.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (!selectors.split(',').some((one) => one.trim() === selector)) continue;
        for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) names[name] = value.trim();
    }
    return names;
}

const base = namesIn(':root');
const ACCENTS = ['joyful', 'luminous', 'sorrowful', 'glorious', 'sacred', 'bible'];
const accents: Record<string, Record<string, string>> = { 'no accent': base, ...Object.fromEntries(ACCENTS.map((name) => [name, namesIn(`[data-accent="${name}"]`)])) };

function brightness(colour: string): number {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new Error(`Not a full colour: ${colour}`);
    const [red, green, blue] = [1, 3, 5].map((start) => {
        const part = parseInt(colour.slice(start, start + 2), 16) / 255;
        return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** As in the accessibility guidelines (WCAG 2): from 1 to 21. Letters need 4.5. */
function contrast(a: string, b: string): number {
    const [light, dark] = [brightness(a), brightness(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ['--surface-0', '--surface-1', '--surface-2'];

describe('the shared colours', () => {
    it('calculates contrast as the guidelines do', () => {
        expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 1);
        expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    });

    for (const surface of SURFACES) {
        for (const text of ['--text-strong', '--text', '--text-quiet', '--danger-text', '--success-text']) {
            it(`${text} can be read on ${surface}`, () => {
                expect(contrast(base[text], base[surface])).toBeGreaterThanOrEqual(4.5);
            });
        }
        for (const [name, accent] of Object.entries(accents)) {
            it(`the letters in the accent "${name}" can be read on ${surface}`, () => {
                expect(contrast(accent['--accent-text'], base[surface])).toBeGreaterThanOrEqual(4.5);
            });
        }
        it(`the edge of a control can be seen on ${surface}`, () => {
            expect(contrast(base['--outline'], base[surface])).toBeGreaterThanOrEqual(3);
        });
    }

    for (const [name, accent] of Object.entries(accents)) {
        it(`the letters on a button in the accent "${name}" can be read`, () => {
            expect(contrast(accent['--on-accent'], accent['--accent'])).toBeGreaterThanOrEqual(4.5);
        });
    }

    for (const [name, accent] of Object.entries(accents)) {
        it(`a day on a calendar in the accent "${name}" can be seen, and its number read`, () => {
            expect(contrast(accent['--accent-bead'], base['--surface-1'])).toBeGreaterThanOrEqual(3);
            expect(contrast(base['--on-bead'], accent['--accent-bead'])).toBeGreaterThanOrEqual(4.5);
        });
    }

    it('white letters can be read on the colour for danger', () => {
        expect(contrast('#FFFFFF', base['--danger'])).toBeGreaterThanOrEqual(4.5);
    });

    it('every accent sets the same names', () => {
        const names = Object.keys(accents.joyful).sort();
        expect(names).toContain('--accent-glow');
        for (const accent of ACCENTS) expect(Object.keys(accents[accent]).sort(), accent).toEqual(names);
        expect(Object.keys(base)).toEqual(expect.arrayContaining(names));
    });

    it('a class of mysteries has its colour in one place only', () => {
        const found = styleSources(/\.(css|tsx?)$/).filter(([, text]) => /#(3B5B8C|6E4A8D|8B2A3D|C5A059)\b|rgba?\((59, ?91, ?140|110, ?74, ?141|139, ?42, ?61|197, ?160, ?89)/i.test(text));
        expect(found.map(([file]) => file)).toEqual([]);
    });

    it('no other file sets names or looks for the whole page, because those stay when another tab is opened', () => {
        const found = styleSources(/\.css$/).filter(([, text]) => /(^|[},])\s*(:root|html|body|\*|\[data-theme[^\]]*\])\s*[,{]/.test(text));
        expect(found.map(([file]) => file)).toEqual([]);
    });
});

/** The styles and components of the app, without src/styles, the old player and the tests. */
function styleSources(kind: RegExp): [file: string, text: string][] {
    const files = readdirSync('src', { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).replace(/\\/g, '/'));
    return files
        .filter((file) => kind.test(file) && !/^src\/(styles|legacy|test)\/|\.test\./.test(file))
        .map((file) => [file, readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);
}
