import { expect, it } from 'vitest';
import { withoutSigns } from './aiSigns';

it.each([
    // As the owner saw it on January 1, 2027
    ['Brothers and sisters,\n\n<<<BIBLE\n“Now faith is assurance.”\n(Hebrews 11:1)\nBIBLE>>> This short sentence invites us.', 'Brothers and sisters,\n\n“Now faith is assurance.”\n(Hebrews 11:1)\n\nThis short sentence invites us.'],
    ['One.\n\n<<<BIBLE\nTwo.\nBIBLE>>>\n\nThree.', 'One.\n\nTwo.\n\nThree.'],
    ['One.\n<<<BIBLIA\nDos.\nBIBLIA>>>\nTres.', 'One.\nDos.\n\nTres.'],
    ['We read <<<BIBLE “Two.” BIBLE>>> and we listen.', 'We read “Two.” and we listen.'],
    ['We read <<< BIBLE “Two” BIBLE >>>.', 'We read “Two”.'],
    ['<<<NOTES\nOne.\nNOTES>>>', 'One.'],
    ['<<<\nOne.\n>>>', 'One.'],
])('%#: the signs go, and the paragraphs stay', (text, clean) => expect(withoutSigns(text)).toBe(clean));

it('everything else stays', () => {
    for (const text of ['The BIBLE is one book of many.', 'Dice: <<Yo soy el camino>> y vive.', 'One.\n\n- Two\n- Three', '3 > 2 and 1 < 2', '']) expect(withoutSigns(text)).toBe(text);
});
