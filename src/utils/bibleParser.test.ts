import { describe, expect, it } from 'vitest';
import { getDailyReadingChunks } from './bibleParser';

describe('the response of a psalm', () => {
    it.each(['(17b)', '(2)', '(cf. 1)', '(see Luke 21:28)', '(1a; 3a)', '(7a , 8a)', '(Lc 21, 28)', '(cf 2a)'])('%s is not said', (verse) => {
        expect(getDailyReadingChunks(`R. ${verse} Invented response.\nInvented verse.`, 'en')).toEqual(['Response. Invented response.', 'Invented verse.']);
        expect(getDailyReadingChunks(`R. ${verse} Invented response.`, 'es')).toEqual(['Respuesta. Invented response.']);
    });

    it('words in brackets are said', () => {
        expect(getDailyReadingChunks('R. (or) Alleluia.', 'en')).toEqual(['Response. (or) Alleluia.']);
    });
});
