import { expect, it } from 'vitest';
import { sourceTitle, STARTERS, styleLine } from './inspirationWords';

const item = (sourceText: string, lang = 'en') => ({ sourceText, lang });

it('a suggestion has its own title in the other language, both ways', () => {
    expect(STARTERS.en.map(({ id }) => id)).toEqual(STARTERS.es.map(({ id }) => id));
    STARTERS.en.forEach(({ title }, index) => {
        expect(sourceTitle(item(title), 'es')).toBe(STARTERS.es[index].title);
        expect(sourceTitle(item(STARTERS.es[index].title, 'es'), 'en')).toBe(title);
        expect(sourceTitle(item(title), 'en')).toBe(title);
    });
});

it.each([
    ['Gospel — Luke 2:16-21', 'Evangelio — Lucas 2:16-21'],
    ['First Reading — 1 John 2:18-21', 'Primera Lectura — 1 Juan 2:18-21'],
    ['Responsorial Psalm — Psalm 96:1-2, 11-12', 'Salmo Responsorial — Salmo 96:1-2, 11-12'],
    ['Alleluia — See Luke 2:10-11', 'Aleluya — Cf. Lucas 2:10-11'],
    ['Second Reading — Song of Songs 2:8-14', 'Segunda Lectura — Cantar de los Cantares 2:8-14'],
])('a reading of the Mass: %s', (english, spanish) => {
    expect(sourceTitle(item(english), 'es')).toBe(spanish);
    expect(sourceTitle(item(spanish, 'es'), 'en').replace('Song of Solomon', 'Song of Songs')).toBe(english);
});

it('the old names of the readings, a citation alone, and the signs of the Spanish list', () => {
    expect(sourceTitle(item('Salmo Responsorial — Salmo 96, 1-2. 11-12', 'es'), 'en')).toBe('Responsorial Psalm — Psalm 96:1-2, 11-12');
    expect(sourceTitle(item('Reading I — Genesis 1:1-5'), 'es')).toBe('Primera Lectura — Génesis 1:1-5');
    expect(sourceTitle(item('Luke 1:26-38'), 'es')).toBe('Lucas 1:26-38');
});

it('what the person wrote stays word for word', () => {
    for (const own of ['La paciencia en la familia', 'Comfort for my mother in May 2026', 'Hope in hard times', 'Mark 3 things I am thankful for']) {
        expect(sourceTitle({ sourceText: own, lang: 'en', sourceType: 'custom' }, 'es')).toBe(own);
    }
    expect(sourceTitle(item('Hope in hard times'), 'es')).toBe('Hope in hard times');
});

it('the style in the language of the app', () => {
    expect(styleLine({ mode: 'standard', duration: 'medium', tone: 'pastoral' }, 'es')).toBe('Estándar • Medio • Pastoral');
    expect(styleLine({ mode: 'abstract', duration: 'long', tone: 'reflective' }, 'es')).toBe('Abstracto • Largo • Reflexivo');
    expect(styleLine({ mode: 'standard', duration: 'short', tone: 'teaching' }, 'en')).toBe('Standard • Short • Teaching');
    expect(styleLine({ mode: 'standard', duration: 'short', tone: 'an old one' }, 'es')).toBe('Estándar • Corto • an old one');
});
