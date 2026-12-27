import { describe, expect, it } from 'vitest';
import { citationForVoice } from './citationForVoice';

/** Every form was found in the answers of USCCB, Evangelizo and Vatican News in December 2026. */
describe('the place in the Bible, as the voice says it', () => {
    it.each([
        ['Luke 1:39-45', 'Luke, 1, verses 39 to 45'],
        ['Isaiah 52:7', 'Isaiah, 52, verse 7'],
        ['Zephaniah 3:1-2, 9-13', 'Zephaniah, 3, verses 1 to 2, and 9 to 13'],
        ['2 Samuel 7:1-5, 8b-12, 14a, 16', '2 Samuel, 7, verses 1 to 5, 8 to 12, 14, and 16'],
        ['Acts 6:8-10; 7:54-59', 'Acts, 6, verses 8 to 10, and chapter 7, verses 54 to 59'],
        ['Genesis 15:1-6, 21:1-3', 'Genesis, 15, verses 1 to 6, and chapter 21, verses 1 to 3'],
        ['First Letter of John 1:5—2:2', 'First Letter of John, 1, verse 5, to chapter 2, verse 2'],
        ['Letter of St. Paul to the Ephesians 1,3-6.15-18', 'Letter of Saint Paul to the Ephesians, 1, verses 3 to 6, and 15 to 18'],
        ['Sirach 24, 1-4. 12-16', 'Sirach, 24, verses 1 to 4, and 12 to 16'],
        ['Psalm 128:1-2, 3, 4-5', 'Psalm, 128, verses 1 to 5'],
        ['Psalm 98:1, 2-3, 3-4, 5-6', 'Psalm, 98, verses 1 to 6'],
        ['Psalm 31:3cd-4, 6 and 8ab, 16bc and 17', 'Psalm, 31, verses 3 to 4, 6, 8, and 16 to 17'],
        ['1 Samuel 2:1, 4-5, 6-7, 8abcd', '1 Samuel, 2, verses 1, and 4 to 8'],
        ['See Luke 21:28', 'Luke, 21, verse 28'],
        ['cf. Luke 1:28', 'Luke, 1, verse 28'],
        ['Lk 1:28', 'Luke, 1, verse 28'],
        ['Jude 17, 20b-25', 'Jude, verses 17, and 20 to 25'],
        ['Philemon 7-20', 'Philemon, verses 7 to 20'],
        ['Psalm 23', 'Psalm, 23'],
        ['John 1:1-18 or 1:1-5, 9-14', 'John, 1, verses 1 to 18'],
        ['Colossians 3:15; Hebrews 4:12', 'Colossians, 3, verse 15, and Hebrews, 4, verse 12'],
    ])('English: %s', (citation, said) => expect(citationForVoice(citation, 'en')).toBe(said));

    it.each([
        ['Lucas 1, 39-45', 'Lucas, 1, versículos 39 al 45'],
        ['Lucas 1:39-45', 'Lucas, 1, versículos 39 al 45'],
        ['Isaías 9, 1-3. 5-6', 'Isaías, 9, versículos 1 al 3, y 5 al 6'],
        ['2 Samuel 7, 1-5. 8-12. 14. 16', '2 Samuel, 7, versículos 1 al 5, 8 al 12, 14, y 16'],
        ['Hechos 6, 8-10; 7, 54-60', 'Hechos, 6, versículos 8 al 10, y capítulo 7, versículos 54 al 60'],
        ['1 Juan 1, 5–2, 2', '1 Juan, 1, versículo 5, al capítulo 2, versículo 2'],
        ['Carta del apóstol san Pablo a los Efesios 1, 3-6. 15-18', 'Carta del apóstol san Pablo a los Efesios, 1, versículos 3 al 6, y 15 al 18'],
        ['Cantar de los Cantares 2, 8-14', 'Cantar de los Cantares, 2, versículos 8 al 14'],
        ['Sirácida 3, 3-7. 14-17a', 'Sirácida, 3, versículos 3 al 7, y 14 al 17'],
        ['Salmo 19 (18), 2-3. 4-5', 'Salmo, 19, versículos 2 al 5'],
        ['Salmo 30, 3cd-4. 6 y 8ab. 16bc y 17', 'Salmo, 30, versículos 3 al 4, 6, 8, y 16 al 17'],
        ['Salmo 104, 1-2, 3-4', 'Salmo, 104, versículos 1 al 4'],
        ['1 Salmo 2, 1. 4-5. 6-7. 8', '1 Salmo, 2, versículos 1, y 4 al 8'],
        ['Juan 1, 1-18 o 1, 1-5. 9-14', 'Juan, 1, versículos 1 al 18'],
        ['Cfr. Lucas 1, 28', 'Lucas, 1, versículo 28'],
        ['Judas 17. 20-25', 'Judas, versículos 17, y 20 al 25'],
        ['Tito 2, 11', 'Tito, 2, versículo 11'],
    ])('Spanish: %s', (citation, said) => expect(citationForVoice(citation, 'es')).toBe(said));

    it('what it cannot read is said as it is written, and nothing is said when there is nothing', () => {
        expect(citationForVoice('From the common of martyrs', 'en')).toBe('From the common of martyrs');
        expect(citationForVoice('Luke 1:x-y', 'en')).toBe('Luke 1:x-y');
        for (const nothing of ['', '  ', undefined]) expect(citationForVoice(nothing, 'es')).toBe('');
    });
});
