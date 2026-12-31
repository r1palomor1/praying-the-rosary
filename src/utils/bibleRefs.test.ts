import { readFileSync } from 'node:fs';
import { chapterNameForVoice } from './bibleParser';
import { describe, expect, it } from 'vitest';
import biblePlan from '../data/bibleInYearPlan.json';
import { BIBLE_BOOKS, bibleBookNames, bookNamed } from './bibleBooks';
import { paragraphsOf, plainText, titleOf, type BibleBookText } from './biblePassage';
import { MASS_NUMBERS, parseCitation, parseMassCitation, versesOfTitle } from './bibleRefs';

const books = new Map<string, BibleBookText>();
const bookText = (language: 'en' | 'es', id: string) => {
    const path = `public/bible/v1/${language}/${id}.json`;
    if (!books.has(path)) books.set(path, JSON.parse(readFileSync(path, 'utf8')));
    return books.get(path)!;
};
type Refs = ReturnType<typeof parseCitation>;
/** Short: "1SA 3", "PSA 25:4-5". */
const short = (refs: Refs) => refs.map(({ book, chapter, fromVerse, toVerse }) => `${book} ${chapter}${fromVerse || toVerse ? `:${fromVerse ?? 1}-${toVerse ?? ''}` : ''}`);
const textOf = (language: 'en' | 'es', [ref]: Refs) => plainText(paragraphsOf(bookText(language, ref.book), ref));

describe('the names of the books', () => {
    it('there are 73, and no name stands for two of them', () => {
        expect(BIBLE_BOOKS).toHaveLength(73);
        for (const book of BIBLE_BOOKS) for (const name of [book.en, book.es, ...book.others]) expect(bookNamed(name)?.id, name).toBe(book.id);
    });

    it('capitals and accents make no difference', () => {
        for (const name of ['isaias', 'ISAÍAS', 'Isaiah', 'is']) expect(bookNamed(name)?.id).toBe('ISA');
        expect(bookNamed('Song of Songs')?.id).toBe('SNG');
        expect(bookNamed('Ecclesiasticus')?.id).toBe('SIR');
        expect(bookNamed('Hezekiah')).toBeUndefined();
    });

    it('one psalm is a Salmo, the book is Salmos', () => expect([bibleBookNames.Psalm, bibleBookNames.Psalms]).toEqual(['Salmo', 'Salmos']));
});

describe('a citation', () => {
    it.each([
        ['Genesis 1-2', ['GEN 1', 'GEN 2']], ['Psalm 19', ['PSA 19']], ['Salmo 19', ['PSA 19']], ['Proverbs 1:1-7', ['PRO 1:1-7']], ['Song of Solomon 1', ['SNG 1']],
        ['1 Samuel 3-4', ['1SA 3', '1SA 4']], ['Jude', ['JUD 1']], ['Jude 1', ['JUD 1']], ['Obadiah 1', ['OBA 1']], ['Philemon', ['PHM 1']], ['2 John, 3 John', ['2JN 1', '3JN 1']],
        ['Luke 20-22:38', ['LUK 20', 'LUK 21', 'LUK 22:1-38']],
        ['Luke 22:39-24', ['LUK 22:39-71', 'LUK 23', 'LUK 24']],
        ['Esther 3, 13', ['EST 3']], ['Esther 4, 14', ['EST 4']], ['Esther 15, 6-7', ['EST 5', 'EST 6', 'EST 7']], ['Esther 8, 16', ['EST 8']],
        ['Esther 9-11', ['EST 9', 'EST 10']], ['Esther 10-12', ['EST 10', 'EST 1:1-1']], ['Esther 1-2', ['EST 1', 'EST 2']],
        // As the readings of the Mass are cited
        ['Psalm 25:4-5ab, 8-9, 10 and 14', ['PSA 25:4-5', 'PSA 25:8-9', 'PSA 25:10-10', 'PSA 25:14-14']],
        ['2 Samuel 7:1-5, 8b-12, 14a, 16', ['2SA 7:1-5', '2SA 7:8-12', '2SA 7:14-14', '2SA 7:16-16']],
        ['Isaiah 45:6c-8, 18, 21c-25', ['ISA 45:6-8', 'ISA 45:18-18', 'ISA 45:21-25']],
        ['1 Corinthians 12:31—13:8a', ['1CO 12:31-', '1CO 13:1-8']], ['Genesis 1:1–2:2', ['GEN 1', 'GEN 2:1-2']], ['Exodus 14:15-15:1', ['EXO 14:15-', 'EXO 15:1-1']],
        ['Mark 1:40, 45-2:12, 14', ['MRK 1:40-40', 'MRK 1:45-', 'MRK 2:1-12', 'MRK 2:14-14']], ['Isaiah 1:10; 2:3-4', ['ISA 1:10-10', 'ISA 2:3-4']],
        ['Philemon 7-20', ['PHM 1:7-20']], ['Jude 17, 20b-25', ['JUD 1:17-17', 'JUD 1:20-25']], ['Is. 9, 11', ['ISA 9', 'ISA 11']],
    ])('%s', (citation, refs) => expect(short(parseCitation(citation))).toEqual(refs));

    it.each(['', 'John', 'Hezekiah 1', 'John 22', 'Joel 4', 'John 0', 'John 3:0', 'John 3:16-12', 'John 5-3', 'John 4:1-3:2', 'John 3:x', '3:16', 'John 1, Nobody 2', 'cf. Luke 1:28', '12'])(
        'what cannot be read gives nothing, and never another chapter: "%s"', (citation) => expect(parseCitation(citation)).toEqual([]));

    it('every one of the 365 days, in both languages, is a real text', () => {
        const citations = biblePlan.flatMap((day) => [day.first_reading, day.second_reading, day.psalm_proverbs]).filter((citation) => citation !== null);
        expect(citations.length).toBeGreaterThan(1000);
        for (const citation of citations) for (const language of ['en', 'es'] as const) {
            const refs = parseCitation(citation);
            expect(refs.length, citation).toBeGreaterThan(0);
            for (const ref of refs) {
                const text = plainText(paragraphsOf(bookText(language, ref.book), ref));
                expect(text, `${citation}, ${language}`).toMatch(new RegExp(`^(A Prayer of Jesus|Oración de Jesús)?[^[\\]]*\\[${ref.fromVerse ?? 1}\\] \\P{L}*\\p{L}`, 'u'));
                if (ref.toVerse) expect(text, `${citation}, ${language}`).toContain(`[${ref.toVerse}] `);
            }
            const titles = refs.map((ref) => titleOf(ref, language));
            expect(new Set(titles).size).toBe(titles.length);
            for (const title of titles) expect(chapterNameForVoice(title, language), title).toMatch(/^(\d )?[\p{L} ]+, \d+(, (verse|versículo) \d+|, verses \d+ to \d+|, versículos \d+ al \d+)?$/u);
        }
    });
});

it('the days together read the whole Bible, but for four verses that the plan leaves out', () => {
    const asked = new Set(biblePlan.flatMap((day) => [day.first_reading, day.second_reading, day.psalm_proverbs]).flatMap((citation) => (citation ? parseCitation(citation) : []))
        .flatMap((ref) => paragraphsOf(bookText('en', ref.book), ref).flatMap(({ verses }) => verses.map(({ v }) => `${ref.book} ${ref.chapter}:${v}`))));
    const all = BIBLE_BOOKS.flatMap(({ id }) => bookText('en', id).chapters.flatMap(({ n, paragraphs }) => paragraphs.flatMap(({ verses }) => verses.filter(({ v }) => v).map(({ v }) => `${id} ${n}:${v}`))));
    expect(all.length).toBeGreaterThan(35_000);
    expect(all.filter((verse) => !asked.has(verse))).toEqual(['PRO 17:25', 'PRO 17:26', 'PRO 17:27', 'PRO 17:28']);
});

describe('Esther: the additions are where the table says', () => {
    it.each([
        ['the dream', 'Esther 10-12', 1, /slept|dream/i, /sueño/i], ['the letter of Haman', 'Esther 3, 13', 0, /Ruling over many nations/, /Gobernando sobre muchas naciones/],
        ['the prayer of Mordecai', 'Esther 4, 14', 0, /\[18\] \[He prayed to the Lord/, /\[18\] \[Oró al Señor/], ['the prayer of Esther', 'Esther 4, 14', 0, /deliver us from the hand of those/, /líbranos de la mano/],
        ['before the king', 'Esther 15, 6-7', 0, /glorious apparel/, /gloriosa vestidura/], ['the letter of the king', 'Esther 8, 16', 0, /sends greetings to the rulers/, /envía saludos a los gobernantes/],
        ['the dream explained', 'Esther 9-11', 1, /These things have come from God/, /Estas cosas han venido de Dios/],
    ])('%s', (_, citation, part, english, spanish) => {
        expect(textOf('en', [parseCitation(citation)[part]])).toMatch(english);
        expect(textOf('es', [parseCitation(citation)[part]])).toMatch(spanish);
    });
});

describe('the readings of the Mass count some verses otherwise', () => {
    it.each([
        ['Malachi 3:1-4, 23-24', ['MAL 3:1-4', 'MAL 4:5-6']], ['Malachi 3:13-20a', ['MAL 3:13-18', 'MAL 4:1-2']], ['Malachi 3:19-20', ['MAL 4:1-2']],
        ['Joel 3:1-5', ['JOL 2:28-32']], ['Joel 4:12-21', ['JOL 3:12-21']], ['Joel 2:12-18', ['JOL 2:12-18']], ['Isaiah 11:1-10', ['ISA 11:1-10']],
        ['Isaiah 8:23—9:3', ['ISA 9:1-1', 'ISA 9:2-4']], ['Isaiah 9:1-6', ['ISA 9:2-7']], ['Micah 5:1-4a', ['MIC 5:2-5']], ['Hosea 14:2-10', ['HOS 14:1-9']],
        ['2 Samuel 18:9-10, 14b, 24-25a, 30–19:3', ['2SA 18:9-10', '2SA 18:14-14', '2SA 18:24-25', '2SA 18:30-', '2SA 18:33-33', '2SA 19:1-2']],
        ['Zechariah 2:14-17', ['ZEC 2:10-13']], ['Romans 16:25-27', ['ROM 14:24-26']], ['Romans 16:3-9, 16, 22-27', ['ROM 16:3-9', 'ROM 16:16-16', 'ROM 16:22-24', 'ROM 14:24-26']],
        ['2 Corinthians 13:11-13', ['2CO 13:11-12', '2CO 13:14-14']], ['Jonah 1:1—2:2, 11', ['JON 1', 'JON 1:17-17', 'JON 2:1-1', 'JON 2:10-10']],
        ['Psalm 67:2-3, 5, 6, 8', ['PSA 67:1-2', 'PSA 67:4-4', 'PSA 67:5-5', 'PSA 67:7-7']], ['Psalm 51:3-4, 18-19, 20-21ab', ['PSA 51:1-2', 'PSA 51:16-17', 'PSA 51:18-19']],
        ['Psalm 13:4-5, 6abc', ['PSA 13:3-4', 'PSA 13:5-6']], ['Psalm 23:1-3a, 3b-4, 5, 6', ['PSA 23:1-3', 'PSA 23:4-4', 'PSA 23:5-5', 'PSA 23:6-6']],
        // The halves of verse 8 are one verse here
        ['Psalm 96:7-8a, 8b-9, 10', ['PSA 96:7-8', 'PSA 96:9-9', 'PSA 96:10-10']], ['Psalm 29:1-2, 3-4, 3, 9-10', ['PSA 29:1-2', 'PSA 29:3-4', 'PSA 29:9-10']],
        ['Isaiah 38:1-6, 21-22, 7-8', ['ISA 38:1-6', 'ISA 38:21-22', 'ISA 38:7-8']], ['1 Samuel 2:1, 4-5, 6-7, 8abcd', ['1SA 2:1-1', '1SA 2:4-5', '1SA 2:6-7', '1SA 2:8-8']],
        ['Sirach 36:1, 4-5a, 10-17', ['SIR 36:1-2', 'SIR 36:5-6', 'SIR 36:11-17']],
    ])('%s', (citation, refs) => expect(short(parseMassCitation(citation))).toEqual(refs));

    const versesOf = (language: 'en' | 'es', book: string, chapter: number) => bookText(language, book).chapters[chapter - 1].paragraphs
        .filter(({ kind }) => kind !== 'heading').flatMap(({ verses }) => verses.map(({ v }) => Number(v)));

    it.each(['en', 'es'] as const)('each group of verses that moves ends where its chapter ends, or where the next group begins (%s)', (language) => {
        for (const [book, at, from, to, chapter, plus] of MASS_NUMBERS) {
            const verses = versesOf(language, book, chapter);
            expect(verses, `${book} ${at}:${from}-${to}`).toEqual(expect.arrayContaining([from + plus, to + plus]));
            const goesOn = MASS_NUMBERS.some((row) => row[0] === book && row[4] === chapter && row[2] + row[5] === to + plus + 1);
            if (!goesOn) expect(Math.max(...verses), `${book} ${at}:${from}-${to}`).toBe(to + plus);
        }
    });

    it('only a psalm with a title counts it as a verse', () => {
        for (let psalm = 1; psalm <= 150; psalm++) {
            const hasTitle = bookText('en', 'PSA').chapters[psalm - 1].paragraphs[0].kind === 'heading';
            if (versesOfTitle(psalm) > 0) expect(hasTitle, `Psalm ${psalm}`).toBe(true);
        }
    });

    it('and they are the right verses', () => {
        expect(textOf('en', parseMassCitation('Malachi 3:23'))).toMatch(/Elijah the prophet/);
        expect(textOf('en', parseMassCitation('Joel 3:1'))).toMatch(/pour out my Spirit on all flesh/);
        expect(textOf('en', parseMassCitation('Joel 4:13'))).toMatch(/Put in the sickle/);
        expect(textOf('es', parseMassCitation('Joel 3:1'))).toMatch(/derramaré mi Espíritu/i);
    });

    it('the plan of the year counts as our Bible does', () => expect(short(parseCitation('Joel 3'))).toEqual(['JOL 3']));
});

describe('a passage', () => {
    const psalm = parseCitation('Psalm 23:1-2');
    it('has the verses that were asked for, and nothing else', () => {
        expect(textOf('en', psalm)).toBe('[1] The LORD is my shepherd; I shall lack nothing. [2] He makes me lie down in green pastures. He leads me beside still waters.');
        expect(paragraphsOf(bookText('en', 'PSA'), psalm[0])[0]).toEqual({ kind: 'heading', verses: [{ v: '', t: 'A Psalm by David.' }] });
        expect(paragraphsOf(bookText('en', 'PSA'), parseCitation('Psalm 23:2')[0]).map(({ kind }) => kind)).toEqual(['poetry']);
        expect(paragraphsOf(bookText('en', 'PSA'), { book: 'PSA', chapter: 23, fromVerse: 7, toVerse: 9 })).toEqual([]);
    });

    it('a verse that goes on in another paragraph is all there', () => {
        const [first, second, ...more] = paragraphsOf(bookText('en', 'EST'), parseCitation('Esther 1:1')[0]);
        expect([first.verses[0].v, second.verses[0].v]).toEqual(['1', '']);
        expect(more.at(-1)?.verses.at(-1)?.t).toMatch(/from India to Ethiopia/);
    });

    it('has the names under which chapters are saved', () => {
        const titles = (citation: string, language: 'en' | 'es', word = false) => parseCitation(citation).map((ref) => titleOf(ref, language, word));
        expect(titles('Genesis 1', 'en')).toEqual(['Genesis 1']);
        expect(titles('Genesis 1', 'en', true)).toEqual(['Genesis Chapter 1']);
        expect(titles('2 Kings 4', 'es', true)).toEqual(['2 Reyes Capítulo 4']);
        expect(titles('Psalm 19', 'en', true)).toEqual(['Psalms 19']);
        expect(titles('Psalm 119:1-88', 'es')).toEqual(['Salmos 119:1-88']);
        expect(titles('Proverbs 2:20-22', 'es', true)).toEqual(['Proverbios 2:20-22']);
        expect(titles('Song of Solomon 1', 'es')).toEqual(['Cantares 1']);
        expect(titles('Luke 20-22:38', 'en')).toEqual(['Luke 20', 'Luke 21', 'Luke 22:1-38']);
        expect(titles('Esther 10-12', 'en')).toEqual(['Esther 10', 'Esther 1:1']);
    });
});
