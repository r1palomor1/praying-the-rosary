// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailures, runChain } from '../chain.js';
import { evangelizo, parseDay, readCitation, readCopyright } from './evangelizo.js';
import { providers } from './providers.js';
import { dayFrom, replyOf, tidy, tidyCitation, validateDay } from './schema.js';
import { parseFeed, usccbFeed } from './usccb.js';
import { dayFromPage, parseVaticanPage, vaticanNews } from './vatican.js';

/** The structure is real, the words are invented. Pentecost, the Easter Vigil and Palm Sunday were not in the feed yet: their structure is assumed. */
const saved = (name) => readFileSync(`src/test/fixtures/readings/${name}`, 'utf8');
const SUNDAY = '2026-12-27';
const CHRISTMAS = '2026-12-25';
const en = (date) => ({ date, lang: 'en' });
const es = (date) => ({ date, lang: 'es' });
const fromFeed = (input) => {
    const day = parseFeed(saved(`usccb-${input.lang}.rss`), input);
    expect(validateDay(day, input)).toBeNull();
    return day;
};
const outline = ({ readings }) => readings.map(({ kind, title, citation, alternatives }) => [kind, title, citation, ...alternatives.map((other) => other.citation)]);
const reasonFrom = (work) => { try { work(); } catch (error) { return error.reason; } };

beforeEach(() => {
    vi.useFakeTimers({ now: new Date(`${SUNDAY}T23:00:00Z`), toFake: ['Date'] });
    forgetFailures();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('one shape', () => {
    const LONG = 'Invented words, long enough to be a Gospel. '.repeat(2).trim();
    const make = (...readings) => dayFrom({ ...en(SUNDAY), title: ' Test  day ', source: { id: 'x', name: 'X', url: '', copyright: '' }, readings });
    const first = { kind: 'first', citation: 'Test 1:1', text: 'Invented reading.' };
    const gospel = { kind: 'gospel', citation: 'Test 2:2.', text: LONG };

    it('accepts a Gospel with one other reading; with a psalm the day is complete', () => {
        expect(validateDay(make(first, gospel), en(SUNDAY))).toBeNull();
        expect(make(first, gospel)).toMatchObject({ title: 'Test day', complete: false, readings: [{ title: 'Reading I', alternatives: [] }, { title: 'Gospel', citation: 'Test 2:2' }] });
        expect(make(first, { kind: 'psalm', text: 'R. Invented.' }, gospel).complete).toBe(true);
    });

    it.each([
        ['nothing', make(), 'empty'],
        ['only a Gospel', make(gospel), 'incomplete'],
        ['no Gospel', make(first, { ...first, kind: 'second' }), 'incomplete'],
        ['a Gospel of a few words', make(first, { ...gospel, text: 'Invented.' }), 'incomplete'],
        ['a reading without words does not count', make({ ...first, text: '' }, gospel), 'incomplete'],
        ['a tag in a text', make({ ...first, text: 'Invented <b>reading</b>.' }, gospel), 'unreadable'],
        ['a tag in an alternative', make({ ...first, alternatives: [{ citation: '', text: '<p>x' }] }, gospel), 'unreadable'],
        ['the bot check', make({ ...first, text: 'Checking connection' }, gospel), 'unreadable'],
        ['the help page', make({ ...first, text: 'Reader Evangelizo' }, gospel), 'unreadable'],
    ])('refuses %s', (_, day, reason) => expect(validateDay(day, en(SUNDAY))).toBe(reason));

    it('refuses another day or language', () => {
        expect(validateDay(make(first, gospel), en('2026-12-28'))).toBe('wrong_date');
        expect(validateDay(make(first, gospel), es(SUNDAY))).toBe('wrong_date');
    });

    it('changes look-alike letters and spaces, and no words', () => {
        expect(tidy('Isaίas, Malaquίas  y Sofonίas')).toBe('Isaías, Malaquías y Sofonías');
        expect(tidy('Isaίas')).toHaveLength(6);
        expect(tidy('  ¿Cómo?\u00a0 Señor, pingüino \n\n < 5 & más ')).toBe('¿Cómo? Señor, pingüino\n< 5 & más');
        expect(tidy('R.(2a) Invented\nR. Invented')).toBe('R. (2a) Invented\nR. Invented');
        expect(tidyCitation(' Lucas2,\n22-40. ')).toBe('Lucas 2, 22-40');
        expect(tidyCitation('Psalm 31:3cd-4, 6 and 8ab')).toBe('Psalm 31:3cd-4, 6 and 8ab');
    });

    it('keeps the old fields for older versions of the app', () => {
        const day = make(first, gospel);
        expect(replyOf(day)).toMatchObject({ date: '122726', source: '', title: 'Test day', lectionary: '', readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }, {}], v2: day });
    });
});

describe('USCCB feed', () => {
    it('a weekday', () => {
        const day = fromFeed(en('2026-12-26'));
        expect(day).toMatchObject({ title: 'Feast of Saint Stephen, First Martyr', complete: true, source: { id: 'usccb-feed', name: 'USCCB', url: 'https://bible.usccb.org/bible/readings/122626.cfm', copyright: expect.stringMatching(/^Lectionary for Mass.*Copyright ©.*owner\.$/) } });
        expect(outline(day)).toEqual([['first', 'Reading I', 'Acts 6:8-10; 7:54-59'], ['psalm', 'Responsorial Psalm', 'Psalm 31:3cd-4, 6 and 8ab, 16bc and 17'], ['acclamation', 'Alleluia', 'Psalm 118:26a, 27a'], ['gospel', 'Gospel', 'Matthew 10:17-22']]);
        expect(day.readings[1].text).toMatch(/^R\. \(6\) Invented response\.\nInvented words in place of the text, line 1\.\n/);
        expect(outline(fromFeed(es('2026-12-26')))).toEqual([['first', 'Primera Lectura', 'Hechos 6, 8-10; 7, 54-60'], ['psalm', 'Salmo Responsorial', 'Salmo 30, 3cd-4. 6 y 8ab. 16bc y 17'], ['acclamation', 'Aclamación antes del Evangelio', 'Salmo 117, 26. 27'], ['gospel', 'Evangelio', 'Mateo 10, 17-22']]);
    });

    it('a Sunday on which almost every reading has an alternative', () => {
        const day = fromFeed(en(SUNDAY));
        expect(outline(day)).toEqual([
            ['first', 'Reading I', 'Sirach 3:2-6, 12-14', 'Genesis 15:1-6; 21:1-3'], ['psalm', 'Responsorial Psalm', 'Psalm 128:1-2, 3, 4-5', 'Psalm 105:1-2, 3-4, 5-6, 8-9'],
            ['second', 'Reading II', 'Colossians 3:12-21', 'Colossians 3:12-17', 'Hebrews 11:8, 11-12, 17-19'], ['acclamation', 'Alleluia', 'Colossians 3:15a, 16a', 'Hebrews 1:1-2'], ['gospel', 'Gospel', 'Luke 2:22-40', 'Luke 2:22, 39-40'],
        ]);
        expect(outline(fromFeed(es(SUNDAY)))).toEqual([
            ['first', 'Primera Lectura', 'Sirácida 3, 3-7. 14-17a', 'Génesis 15, 1-6; 21, 1-3'], ['psalm', 'Salmo Responsorial', 'Salmo 127, 1-2. 3. 4-5', 'Salmo 104, 1b-2. 3-4. 5-6. 8-9'],
            ['second', 'Segunda Lectura', 'Colosenses 3, 12-21', 'Hebreos 11, 8. 11-12. 17-19'], ['acclamation', 'Aclamación antes del Evangelio', 'Colosenses 3, 15. 16', 'Hebreos 1, 1-2'], ['gospel', 'Evangelio', 'Lucas 2, 22-40', 'Lucas 2, 22. 39-40'],
        ]);
        // The voice reads `text`: no "Or", and no citation in it
        for (const { text, alternatives } of [...day.readings, ...fromFeed(es(SUNDAY)).readings]) {
            for (const words of [text, ...alternatives.map((other) => other.text)]) expect(words).not.toMatch(/^(or|o bien)|\d[:,] ?\d/im);
        }
    });

    it('Christmas: the Mass during the day, and "Or again:" is part of the text', () => {
        for (const input of [en(CHRISTMAS), es(CHRISTMAS)]) {
            const day = fromFeed(input);
            expect(day.source.url).toMatch(/122526-Day\.cfm$/);
            expect(day.readings.map(({ kind }) => kind)).toEqual(['first', 'psalm', 'second', 'acclamation', 'gospel']);
        }
        const letter = fromFeed(en(CHRISTMAS)).readings[2];
        expect(letter.alternatives).toEqual([]);
        expect(letter.text).toContain('\nOr again:\n');
    });

    it('a memorial with "Or" as a heading of its own', () => {
        expect(outline(fromFeed(en('2026-12-21')))[0]).toEqual(['first', 'Reading I', 'Song of Songs 2:8-14', 'Zephaniah 3:14-18a']);
        expect(outline(fromFeed(es('2026-12-21')))[0]).toEqual(['first', 'Primera Lectura', 'Cantar de los Cantares 2, 8-14', 'Sofonías 3, 14-18']);
    });

    it('Pentecost has a Sequence', () => {
        expect(outline(fromFeed(en('2026-05-24')))[3]).toEqual(['sequence', 'Sequence', 'Veni, Sancte Spiritus']);
        expect(outline(fromFeed(es('2026-05-24')))[3]).toEqual(['sequence', 'Secuencia', '']);
    });

    it('the Easter Vigil keeps every reading, in order', () => {
        expect(outline(fromFeed(en('2026-04-04'))).map(([kind, title]) => `${kind} ${title}`)).toEqual([
            'first Reading I', 'psalm Responsorial Psalm', 'second Reading II', 'psalm Responsorial Psalm', 'other Reading III', 'psalm Responsorial Psalm', 'other Reading VII', 'other Epistle', 'psalm Responsorial Psalm', 'gospel Gospel',
        ]);
        expect(outline(fromFeed(es('2026-04-04')))).toContainEqual(['other', 'Epístola', 'Romanos 6, 3-11']);
        expect(outline(fromFeed(es('2026-04-04')))).toContainEqual(['other', 'Tercera lectura', 'Éxodo 14, 15–15, 1']);
    });

    it('Palm Sunday, and in Lent no Alleluia', () => {
        expect(outline(fromFeed(en('2026-03-29')))).toEqual([
            ['other', 'The Commemoration of the Lord’s Entrance into Jerusalem', 'Matthew 21:1-11'], ['first', 'Reading I', 'Isaiah 50:4-7'], ['psalm', 'Responsorial Psalm', 'Psalm 22:8-9'], ['second', 'Reading II', 'Philippians 2:6-11'],
            ['acclamation', 'Verse Before the Gospel', 'Philippians 2:8-9'], ['gospel', 'Gospel', 'Matthew 26:14—27:66', 'Matthew 27:11-54'],
        ]);
    });

    it('an empty and a wrong page', () => {
        expect(reasonFrom(() => parseFeed('', en(SUNDAY)))).toBe('empty');
        expect(reasonFrom(() => parseFeed(saved('bot-check.html'), en(SUNDAY)))).toBe('empty');
        expect(reasonFrom(() => parseFeed(saved('usccb-en.rss'), en('2026-12-28')))).toBe('wrong_date');
        const onlyLinks = saved('usccb-en.rss').replaceAll('h4', 'h5');
        expect(validateDay(parseFeed(onlyLinks, en(SUNDAY)), en(SUNDAY))).toBe('empty');
    });

    it('has the last ten days, and none ahead', () => {
        expect(['2026-12-28', SUNDAY, '2026-12-17', '2026-12-16'].map((date) => usccbFeed.supports(en(date)))).toEqual([false, true, true, false]);
    });
});

describe('Evangelizo', () => {
    it('a whole day from one answer', () => {
        const day = parseDay(saved('evangelizo-en.txt'), en(SUNDAY), readCopyright(saved('evangelizo-gospel.txt')));
        expect(validateDay(day, en(SUNDAY))).toBeNull();
        expect(day).toMatchObject({ title: 'The Holy Family', complete: true, source: { name: 'Evangelizo', url: 'https://dailygospel.org/AM/gospel', copyright: 'Copyright © Invented Owner' } });
        expect(outline(day)).toEqual([['first', 'Reading I', 'Genesis 15:1-6; 21:1-3'], ['psalm', 'Responsorial Psalm', 'Psalm 105:1b-2, 3-4, 5-6, 8-9'], ['second', 'Reading II', 'Letter to the Hebrews 11:8, 11-12, 17-19'], ['gospel', 'Gospel', 'Luke 2:22-40']]);
        const spanish = parseDay(saved('evangelizo-es.txt'), es(SUNDAY), '');
        expect(outline(spanish)).toEqual([['first', 'Primera Lectura', 'Génesis 15, 1-6; 17, 5; 21, 1-3'], ['psalm', 'Salmo Responsorial', 'Salmo 105 (104), 1b-2. 3-4. 5-6. 8-9'], ['second', 'Segunda Lectura', 'Carta a los Hebreos 11, 8. 11-12. 17-19'], ['gospel', 'Evangelio', 'Lucas 2, 22-40']]);
    });

    it('a weekday has a psalm or a canticle in the middle, and a day without a psalm has a letter there', () => {
        const without = (...names) => names.reduce((page, name) => page.replace(new RegExp(`${name} <font[\\s\\S]*?<br /><br /><br />\n`), ''), saved('evangelizo-en.txt'));
        expect(parseDay(without('Letter to the Hebrews'), en(SUNDAY), '').readings.map(({ kind }) => kind)).toEqual(['first', 'psalm', 'gospel']);
        expect(parseDay(without('Letter to the Hebrews').replace('Psalms', 'Book of Daniel'), en(SUNDAY), '').readings.map(({ kind }) => kind)).toEqual(['first', 'psalm', 'gospel']);
        expect(parseDay(without('Psalms'), en(SUNDAY), '')).toMatchObject({ complete: false, readings: [{ kind: 'first' }, { kind: 'second' }, { kind: 'gospel' }] });
    });

    it.each([
        ['Book of Genesis 15,1-6.21,1-3.', 'en', 'Genesis 15:1-6; 21:1-3'], ['First Letter of John 1,5-10.2,1-2.', 'en', 'First Letter of John 1:5-10; 2:1-2'], ['Psalms 124(123),2-3.4-5.7cd-8.', 'en', 'Psalm 124:2-3, 4-5, 7cd-8'],
        ['Evangelio según San Mateo 2,13-18.', 'es', 'Mateo 2, 13-18'], ['Libro de los Hechos de los Apóstoles 6,8-10.', 'es', 'Hechos de los Apóstoles 6, 8-10'], ['A title without numbers', 'en', 'A title without numbers'],
    ])('%s', (title, lang, citation) => expect(readCitation(title, lang)).toBe(citation));

    it('an empty and a wrong page', () => {
        expect(validateDay(parseDay('', en(SUNDAY), ''), en(SUNDAY))).toBe('empty');
        expect(reasonFrom(() => parseDay(saved('evangelizo-help.html'), en(SUNDAY), ''))).toBe('empty');
        expect(readCopyright('Only a text.')).toBe('');
    });

    it('has 30 days either side, and asks two questions for a day', async () => {
        expect(['2026-11-27', '2026-11-28', '2027-01-25', '2027-01-26'].map((date) => evangelizo.supports(en(date)))).toEqual([false, true, true, false]);
        vi.stubGlobal('fetch', vi.fn(async (url) => new Response(url.includes('type=all') ? saved('evangelizo-es.txt') : saved('evangelizo-gospel.txt'))));
        expect((await evangelizo.load(es(SUNDAY), {})).source.copyright).toBe('Copyright © Invented Owner');
        expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
            'https://feed.evangelizo.org/v2/reader.php?date=20261227&lang=SP&type=all', 'https://feed.evangelizo.org/v2/reader.php?date=20261227&lang=SP&type=reading&content=GSP',
        ]);
    });
});

describe('Vatican News', () => {
    it('both readings of a Sunday and the Gospel, but no psalm', () => {
        const day = dayFromPage(saved('vatican-en.html'), en(SUNDAY));
        expect(validateDay(day, en(SUNDAY))).toBeNull();
        expect(day).toMatchObject({ complete: false, source: { name: 'Vatican News', url: 'https://www.vaticannews.va/en/word-of-the-day/2026/12/27.html', copyright: 'Invented notice © Invented Owner.' } });
        expect(outline(day)).toEqual([['first', 'Reading I', 'Sirach 3:2-6, 12-14'], ['second', 'Reading II', 'Letter of St. Paul to the Colossians 3:12-21'], ['gospel', 'Gospel', 'Luke 2:22-40']]);
        expect(outline(dayFromPage(saved('vatican-es.html'), es(SUNDAY)))).toEqual([['first', 'Primera Lectura', 'Génesis 15, 1-6; 21, 1-3'], ['second', 'Segunda Lectura', 'Hebreos 11, 8. 11-12. 17-19'], ['gospel', 'Evangelio', 'Lucas 2, 22. 39-40']]);
        for (const { text } of day.readings) expect(text).toMatch(/^Invented words/);
    });

    it('the reflection route sends what it always sent, without the list of headings', () => {
        const page = parseVaticanPage(saved('vatican-es.html'), 'es');
        expect(Object.keys(page)).toEqual(['readings', 'reflection']);
        expect(page.readings.map(({ title }) => title)).toEqual(['Lectura del Día', 'Evangelio del Día']);
        expect(page.reflection).toEqual({ title: 'Las Palabras de los Papas', content: 'Palabras inventadas en lugar del texto, línea 1.' });
    });

    it('an empty and a wrong page', () => {
        for (const page of ['', saved('bot-check.html')]) expect(validateDay(dayFromPage(page, en(SUNDAY)), en(SUNDAY))).toBe('empty');
    });
});

describe('one source after the other', () => {
    const NAMES = { 'usccb-feed': 'usccb.org', evangelizo: 'evangelizo', 'vatican-news': 'vaticannews' };
    /** Only these sources answer. The others say no, or send a page that is not theirs. */
    const only = (working, failure = () => new Response('', { status: 403 })) => vi.stubGlobal('fetch', vi.fn(async (url) => {
        const lang = /lecturas|lang=SP|\/es\//.test(url) ? 'es' : 'en';
        if (!working.some((id) => url.includes(NAMES[id]))) return failure();
        if (url.includes('usccb.org')) return new Response(saved(`usccb-${lang}.rss`));
        if (url.includes('vaticannews')) return new Response(saved(`vatican-${lang}.html`));
        return new Response(saved(url.includes('type=all') ? `evangelizo-${lang}.txt` : 'evangelizo-gospel.txt'));
    }));

    for (const input of [en(SUNDAY), es(SUNDAY)]) {
        it.each([
            [['usccb-feed', 'evangelizo', 'vatican-news'], 'usccb-feed'], [['evangelizo', 'vatican-news'], 'evangelizo'], [['usccb-feed', 'vatican-news'], 'usccb-feed'], [['vatican-news'], 'vatican-news'],
        ])(`${input.lang}, working: %s`, async (working, expected) => {
            for (const failure of [undefined, () => new Response(saved('bot-check.html')), () => new Response(''), () => { throw new TypeError('lost'); }]) {
                only(working, failure);
                const { data, source } = await runChain(providers, input);
                expect([source, data.source.id, data.lang, validateDay(data, input)]).toEqual([expected, expected, input.lang, null]);
            }
        });
    }

    it('with none of them it says so', async () => {
        only([]);
        await expect(runChain(providers, en(SUNDAY))).rejects.toMatchObject({ reason: 'all_failed', tried: [{ outcome: 'http_403' }, { outcome: 'http_403' }, { outcome: 'http_403' }] });
    });

    it('a feed that has not a day yet does not rest: it may have the next day someone asks for', async () => {
        only(['usccb-feed', 'evangelizo', 'vatican-news']);
        for (let i = 0; i < 4; i++) expect((await runChain(providers, en('2026-12-24'))).source).toBe('evangelizo');
        expect((await runChain(providers, en(SUNDAY))).source).toBe('usccb-feed');
    });

    it('for a day far away only Vatican News is asked', async () => {
        only(['usccb-feed', 'evangelizo', 'vatican-news']);
        expect((await runChain(providers, en('2027-03-07'))).tried.map(({ id }) => id)).toEqual(['vatican-news']);
        expect(vaticanNews.supports(en('2020-01-01'))).toBe(true);
    });
});
