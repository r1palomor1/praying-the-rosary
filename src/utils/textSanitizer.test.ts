import { describe, expect, it } from 'vitest';
import { formatCitation } from './textSanitizer';

describe('formatCitation', () => {
    it.each([
        ['es', 'Sirácida 3, 3-7. 14-17a', 'Sirácida 3:3-7, 14-17a'],
        ['es', 'Salmo 30, 3cd-4. 6 y 8ab. 16bc y 17', 'Salmo 30:3cd-4, 6 y 8ab, 16bc y 17'],
        ['es', 'Cfr. Lucas 2, 10-11', 'Cfr. Lucas 2:10-11'],
        ['es', 'Génesis 15, 1-6; 21, 1-3', 'Génesis 15:1-6; 21:1-3'],
        ['en', 'Acts 6:8-10; 7:54-59', 'Acts 6:8-10; 7:54-59'],
        ['es', '', 'Lectura'],
        ['en', undefined, 'Reading'],
    ])('%s: %s', (language, citation, shown) => expect(formatCitation(citation, language)).toBe(shown));
});
