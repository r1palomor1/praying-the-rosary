/**
 * Makes src/data/biblePlanGospel2027.json: the whole Bible in 2027, with a Gospel every day from January 10.
 *
 *     node scripts/bible/make-gospel-plan.mjs
 *
 * Days 1 to 9 are those of the first plan (src/data/bibleInYearPlan.json), so nobody has to begin again. From day 10,
 * the Baptism of the Lord, each day has a part of the story, a psalm or words of wisdom, and a Gospel. The dates are
 * the feasts of 2027; another year needs its own dates and its own file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { BIBLE_BOOKS } from '../../src/utils/bibleBooks.js';
import { paragraphsOf, plainText } from '../../src/utils/biblePassage.js';
import { parseCitation } from '../../src/utils/bibleRefs.js';

const from = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const firstPlan = from('src/data/bibleInYearPlan.json');
const books = new Map(BIBLE_BOOKS.map(({ id }) => [id, from(`public/bible/v1/en/${id}.json`)]));
const orderOfBooks = [...books.keys()];
const countWords = (text) => (text.match(/\p{L}+/gu) ?? []).length;
const sum = (numbers) => numbers.reduce((all, one) => all + one, 0);
const day = (monthAndDay) => Math.round((Date.parse(`2027-${monthAndDay}T00:00Z`) - Date.parse('2027-01-01T00:00Z')) / 86_400_000) + 1;
const BEGIN = day('01-10');

// ─── Passages ──────────────────────────────────────────────────────────────

function passage(book, chapter, fromVerse, toVerse) {
    const ref = { book, chapter, ...(fromVerse && { fromVerse, toVerse }) };
    return { ...ref, words: countWords(plainText(paragraphsOf(books.get(book), ref)).replace(/\[\d+\]/g, '')) };
}
const chapters = (book, first = 1, last = books.get(book).chapters.length) => Array.from({ length: last - first + 1 }, (_, index) => passage(book, first + index));

/** The verses of a chapter with their words, and whether a paragraph begins there. */
function versesOf(book, chapter) {
    const verses = [];
    for (const { kind, verses: inParagraph } of books.get(book).chapters.find(({ n }) => n === chapter).paragraphs) {
        if (kind === 'heading') continue;
        inParagraph.forEach(({ v, t }, index) => {
            if (v) verses.push({ verse: Number(v), words: countWords(t), begins: index === 0 });
            else if (verses.length > 0) verses.at(-1).words += countWords(t);
        });
    }
    return verses;
}

// ─── Sharing out ───────────────────────────────────────────────────────────

/** Cuts a list into `count` groups in its order, so that the cost of all groups together is the least. */
function cut(length, count, costOf, longest = length) {
    let best = [0, ...Array(length).fill(Infinity)];
    const begins = [];
    for (let group = 0; group < count; group++) {
        const next = Array(length + 1).fill(Infinity);
        const begin = [];
        for (let to = group + 1; to <= length - (count - 1 - group); to++) {
            for (let at = to - 1; at >= group && at >= to - longest; at--) {
                const cost = best[at] + costOf(at, to, group);
                if (cost < next[to]) [next[to], begin[to]] = [cost, at];
            }
        }
        begins.push(begin);
        best = next;
    }
    const groups = [];
    for (let group = count - 1, to = length; group >= 0; group--) {
        groups.unshift([begins[group][to], to]);
        to = begins[group][to];
    }
    return groups;
}
const sumsOf = (list) => list.reduce((sums, { words }) => [...sums, sums.at(-1) + words], [0]);

/** Whole chapters over some days, as even as possible together with what those days already have. */
function overDays(list, alreadyThere) {
    const sums = sumsOf(list);
    return cut(list.length, alreadyThere.length, (at, to, group) => (alreadyThere[group] + sums[to] - sums[at]) ** 2, 14).map(([at, to]) => list.slice(at, to));
}

/** One chapter in parts, which begin with a paragraph where that is possible. */
function inPieces(book, chapter, count) {
    if (count === 1) return [passage(book, chapter)];
    const verses = versesOf(book, chapter);
    const sums = sumsOf(verses);
    const even = sums.at(-1) / count;
    const cost = (at, to) => (sums[to] - sums[at] - even) ** 2 + (at > 0 && !verses[at].begins ? even ** 2 * 0.35 : 0);
    return cut(verses.length, count, cost).map(([at, to]) => passage(book, chapter, verses[at].verse, verses[to - 1].verse));
}

/** Chapters in exactly `count` parts. The long ones are divided. */
function inParts(list, count) {
    const pieces = list.map(() => 1);
    while (sum(pieces) < count) {
        const size = (index) => list[index].words / pieces[index];
        pieces[list.reduce((longest, _, index) => (size(index) > size(longest) ? index : longest), 0)]++;
    }
    return list.flatMap((one, index) => (one.fromVerse ? [one] : inPieces(one.book, one.chapter, pieces[index])));
}

/** Two books side by side, each at its own pace. */
function beside(...lists) {
    return lists.flatMap((list) => {
        const sums = sumsOf(list);
        return list.map((one, index) => ({ one, at: (sums[index] + one.words / 2) / sums.at(-1) }));
    }).sort((a, b) => a.at - b.at).map(({ one }) => one);
}

const story = {};
const prayer = {};
const gospel = {};
const put = (into, first, days) => days.forEach((passages, index) => { into[first + index] = [passages].flat(); });

// ─── The Gospel, with the year of the Church ───────────────────────────────

put(gospel, BEGIN, inParts(chapters('MRK'), day('02-10') - BEGIN));
put(gospel, day('02-10'), inParts(chapters('JHN', 1, 17), day('03-26') - day('02-10')));
// Good Friday, Holy Saturday, Easter
put(gospel, day('03-26'), [
    [passage('JHN', 18), passage('JHN', 19, 1, 37)], passage('JHN', 19, 38, 42),
    passage('JHN', 20, 1, 18), passage('JHN', 20, 19, 31), passage('JHN', 21, 1, 14), passage('JHN', 21, 15, 25),
]);
// "Keep watch" and John the Baptist wait for Advent, the birth of Jesus for Christmas
put(gospel, day('04-01'), inParts([...chapters('MAT', 4, 10), ...chapters('MAT', 12, 23), ...chapters('MAT', 26), ...chapters('LUK', 3)], day('11-28') - day('04-01')));
put(gospel, day('11-28'), inParts([...chapters('MAT', 24, 25), passage('MAT', 3), passage('MAT', 11)], day('12-17') - day('11-28')));
put(gospel, day('12-17'), inPieces('LUK', 1, 8));
put(gospel, day('12-25'), [
    passage('LUK', 2, 1, 20), passage('LUK', 2, 21, 40), passage('LUK', 2, 41, 52),
    passage('MAT', 1), passage('MAT', 2, 1, 12), passage('MAT', 2, 13, 23), passage('JHN', 1, 1, 18),
]);

// ─── A psalm, or words of wisdom ───────────────────────────────────────────

const PSALMS_OF_FEASTS = { '02-10': 51, '03-25': 116, '03-26': 22, '03-27': 16, '03-28': 118, '05-16': 33, '11-28': 25, '12-25': 98, '12-31': 150 };
for (const [date, psalm] of Object.entries(PSALMS_OF_FEASTS)) prayer[day(date)] = [passage('PSA', psalm)];
const taken = [...Object.values(PSALMS_OF_FEASTS), ...firstPlan.slice(0, BEGIN - 1).flatMap(({ psalm_proverbs }) => parseCitation(psalm_proverbs)).filter(({ book }) => book === 'PSA').map(({ chapter }) => chapter)];
const psalms = chapters('PSA').filter(({ chapter }) => !taken.includes(chapter)).flatMap((psalm) => (psalm.chapter === 119 ? inPieces('PSA', 119, 8) : [psalm]));
const freeDays = Array.from({ length: 365 - BEGIN + 1 }, (_, index) => BEGIN + index).filter((one) => !prayer[one]);
const wisdom = inParts(
    [passage('PRO', 2, 6, versesOf('PRO', 2).at(-1).verse), ...chapters('PRO', 3), ...['ECC', 'SNG', 'WIS', 'SIR'].flatMap((book) => chapters(book))],
    freeDays.length - psalms.length,
);
let usedPsalms = 0;
let usedWisdom = 0;
for (const one of freeDays) {
    const isPsalm = usedWisdom === wisdom.length || (usedPsalms < psalms.length && usedPsalms / psalms.length <= usedWisdom / wisdom.length);
    prayer[one] = [isPsalm ? psalms[usedPsalms++] : wisdom[usedWisdom++]];
}

// ─── The story ─────────────────────────────────────────────────────────────

function tell(first, last, list) {
    const days = Array.from({ length: day(last) - day(first) + 1 }, (_, index) => day(first) + index);
    put(story, day(first), overDays(list, days.map((one) => sum([...gospel[one], ...prayer[one]].map(({ words }) => words)))));
}
// Through the desert in Lent, to the border of the promised land on Palm Sunday
tell('01-10', '03-21', [
    ...beside(chapters('GEN', 20), chapters('JOB', 9)), ...chapters('EXO', 1, 18), ...beside(chapters('EXO', 19), chapters('LEV')), ...chapters('NUM'), ...chapters('DEU'),
]);
tell('03-22', '03-26', chapters('LAM'));
story[day('03-27')] = [passage('JON', 2)];
// Into the promised land on Easter Sunday
tell('03-28', '11-27', [
    ...chapters('JOS'), ...chapters('JDG'), ...chapters('RUT'),
    ...beside(chapters('1SA'), chapters('1CH', 1, 9)), ...beside([...chapters('2SA'), ...chapters('1KI', 1, 2)], chapters('1CH', 10)),
    ...beside(chapters('1KI', 3, 11), chapters('2CH', 1, 9)), ...beside(chapters('1KI', 12), chapters('2CH', 10, 20)), ...beside(chapters('2KI', 1, 13), chapters('2CH', 21, 24)),
    ...chapters('JON'), ...chapters('AMO'), ...chapters('HOS'), ...beside(chapters('2KI', 14, 17), chapters('2CH', 25, 28)),
    ...chapters('TOB'), ...chapters('ISA', 1, 35), ...chapters('MIC'), ...beside(chapters('2KI', 18, 20), chapters('2CH', 29, 32)), ...chapters('ISA', 36, 39),
    ...beside(chapters('2KI', 21, 23), chapters('2CH', 33, 35)), ...chapters('ZEP'), ...chapters('NAM'), ...chapters('HAB'), ...chapters('JER'),
    ...chapters('2KI', 24), ...chapters('2CH', 36), ...chapters('OBA'), ...chapters('BAR'), ...chapters('EZK'), ...chapters('DAN'),
    ...chapters('EZR', 1, 6), ...chapters('HAG'), ...chapters('ZEC'), ...chapters('EST'), ...chapters('EZR', 7), ...chapters('NEH'), ...chapters('MAL'), ...chapters('JOL'),
    ...chapters('JDT'), ...chapters('1MA'), ...chapters('2MA'),
    ...chapters('ACT', 1, 14), ...chapters('JAS'), ...chapters('GAL'), ...chapters('ACT', 15, 18), ...chapters('1TH'), ...chapters('2TH'),
    ...chapters('ACT', 19, 19), ...chapters('1CO'), ...chapters('2CO'), ...chapters('ROM'), ...chapters('ACT', 20),
    ...['EPH', 'PHP', 'COL', 'PHM', '1TI', '2TI', 'HEB', '1PE', '2PE', 'JUD'].flatMap((book) => chapters(book)),
]);
// Advent: "Comfort my people", one chapter a day, and from the second Sunday Revelation
const revelation = overDays(chapters('REV', 1, 20), Array.from({ length: 20 }, () => 0));
put(story, day('11-28'), chapters('ISA', 40).map((chapter, index) => [chapter, ...(revelation[day('11-28') + index - day('12-05')] ?? [])]));
put(story, day('12-25'), [
    chapters('TIT'), chapters('1JN', 1, 2), chapters('1JN', 3), passage('2JN', 1), passage('3JN', 1), passage('REV', 21), passage('REV', 22),
]);

// ─── Written down ──────────────────────────────────────────────────────────

const nameOf = (book) => (book === 'PSA' ? 'Psalm' : BIBLE_BOOKS.find(({ id }) => id === book).en);
/** "Genesis 20-21", "John 18, John 19:1-37" */
function cite(passages) {
    const name = nameOf(passages[0].book);
    if (passages.some(({ fromVerse }) => fromVerse)) return passages.map(({ chapter, fromVerse, toVerse }) => `${name} ${chapter}${fromVerse ? `:${fromVerse}-${toVerse}` : ''}`).join(', ');
    const runs = [];
    for (const { chapter } of passages) {
        if (runs.at(-1)?.[1] === chapter - 1) runs.at(-1)[1] = chapter;
        else runs.push([chapter, chapter]);
    }
    return `${name} ${runs.map(([first, last]) => (first === last ? first : `${first}-${last}`)).join(', ')}`;
}
function periodOf(one, [{ book, chapter }]) {
    if (one >= day('12-25')) return 'Christmas';
    if (one >= day('11-28')) return 'Advent';
    if (one >= day('03-22') && one <= day('03-27')) return 'Holy Week';
    const at = orderOfBooks.indexOf(book);
    const until = (last) => at <= orderOfBooks.indexOf(last);
    if (book === 'GEN' || book === 'JOB') return 'Patriarchs';
    if (until('LEV')) return 'Egypt and Exodus';
    if (until('DEU')) return 'Desert Wanderings';
    if (until('RUT')) return 'Conquest and Judges';
    if (until('2SA') || book === '1CH' || (book === '1KI' && chapter < 12) || (book === '2CH' && chapter < 10)) return 'Royal Kingdom';
    if (book === '1KI' || (book === '2KI' && chapter < 18) || (book === '2CH' && chapter < 29) || ['JON', 'AMO', 'HOS'].includes(book)) return 'Divided Kingdom';
    if (['EZR', 'NEH', 'EST', 'JDT', 'HAG', 'ZEC', 'MAL', 'JOL'].includes(book)) return 'Return';
    if (book === '1MA' || book === '2MA') return 'Maccabean Revolt';
    return at >= orderOfBooks.indexOf('ACT') ? 'The Church' : 'Exile';
}

const plan = firstPlan.slice(0, BEGIN - 1);
for (let one = BEGIN; one <= 365; one++) {
    const passages = story[one].sort((a, b) => orderOfBooks.indexOf(a.book) - orderOfBooks.indexOf(b.book) || a.chapter - b.chapter);
    const [first, ...others] = [...new Set(passages.map(({ book }) => book))].map((book) => cite(passages.filter((other) => other.book === book)));
    plan.push({
        day: one, period: periodOf(one, passages),
        first_reading: first, second_reading: others.join(', ') || null, psalm_proverbs: cite(prayer[one]), gospel: cite(gospel[one]),
    });
}
writeFileSync(new URL('../../src/data/biblePlanGospel2027.json', import.meta.url), `[\n${plan.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`);
