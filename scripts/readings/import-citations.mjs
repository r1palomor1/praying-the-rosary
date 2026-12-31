/**
 * Makes public/readings/v1/{year}.json: which passages are read at Mass on each day. No text, only citations.
 *
 * node scripts/readings/import-citations.mjs <folder of cpbjr/catholic-readings-api> [year...]
 * What to know about the list: scripts/readings/README.md
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseMassCitation } from '../../src/utils/bibleRefs.js';

const OUTPUT = new URL('../../public/readings/v1/', import.meta.url);
/** In the order in which they are read. */
const KINDS = [['firstReading', 'first'], ['psalm', 'psalm'], ['secondReading', 'second'], ['gospel', 'gospel']];

/** Slips in the list, seen in its citations. "Esther C" are the Greek prayers, which stand in chapter 4 of our Bible. */
const SLIPS = {
    'Esther C:12, 14-16, 23-25': 'Esther 4:29, 31-33, 40-42',
    'Psalm 23: 1-3a, 3b4, 5, 6': 'Psalm 23:1-3a, 3b-4, 5, 6',
    'Psalm 85:9-10-11-12, 13-14': 'Psalm 85:9-10, 11-12, 13-14',
    'Sirach 51:12 cd-20': 'Sirach 51:12cd-20',
    'Jonah 1:1–2:1-2, 11': 'Jonah 1:1—2:2, 11',
};

/** The list has only four of its readings, and not always the same ones. The Gospel changes with the year. */
const EASTER_VIGIL = [
    ['first', 'Genesis 1:1—2:2'], ['psalm', 'Psalm 104:1-2, 5-6, 10, 12, 13-14, 24, 35'],
    ['second', 'Genesis 22:1-18'], ['psalm', 'Psalm 16:5, 8, 9-10, 11'],
    ['other', 'Exodus 14:15—15:1'], ['psalm', 'Exodus 15:1-2, 3-4, 5-6, 17-18'],
    ['other', 'Isaiah 54:5-14'], ['psalm', 'Psalm 30:2, 4, 5-6, 11-12, 13'],
    ['other', 'Isaiah 55:1-11'], ['psalm', 'Isaiah 12:2-3, 4, 5-6'],
    ['other', 'Baruch 3:9-15, 32—4:4'], ['psalm', 'Psalm 19:8, 9, 10, 11'],
    ['other', 'Ezekiel 36:16-17a, 18-28'], ['psalm', 'Psalm 42:3, 5; 43:3, 4'],
    ['other', 'Romans 6:3-11'], ['psalm', 'Psalm 118:1-2, 16-17, 22-23'],
];
const VIGILS = ['2026-04-04', '2027-03-27'];
/** Left out in the list. */
const MISSING = { '2027-02-01': { psalm: 'Psalm 31:20, 21, 22, 23, 24' } };

/** The longer form of a reading holds the shorter one, "Matthew 4:12-23 or 4:12-17". */
const tidy = (citation) => (SLIPS[citation] ?? citation).replace(/ or .*$/, '').replace(/ & /g, ' and ').replace(/: /g, ':').replace(/\.$/, '')
    .replace(/(?<=\d)[A-Z]+/g, (letters) => letters.toLowerCase()).trim();

const [folder, ...years] = process.argv.slice(2);
mkdirSync(OUTPUT, { recursive: true });
for (const year of years.length ? years : ['2026', '2027']) {
    const days = {};
    for (const file of readdirSync(join(folder, 'readings', year)).sort()) {
        const { date, readings } = JSON.parse(readFileSync(join(folder, 'readings', year, file), 'utf8'));
        if (!/^\d{4}-\d\d-\d\d$/.test(date) || `${date.slice(5)}.json` !== file) throw new Error(`${file} is about ${date}`);
        const all = { ...readings, ...MISSING[date] };
        const day = VIGILS.includes(date) ? [...EASTER_VIGIL, ['gospel', all.gospel]]
            : KINDS.filter(([name]) => all[name]).map(([name, kind]) => [kind, tidy(all[name])]);
        for (const [, citation] of day) if (parseMassCitation(citation).length === 0) throw new Error(`${date}: "${citation}" cannot be read`);
        days[date.slice(5)] = day;
    }
    const lines = Object.entries(days).map(([day, readings]) => `${JSON.stringify(day)}:${JSON.stringify(readings)}`);
    writeFileSync(new URL(`${year}.json`, OUTPUT), `{\n${lines.join(',\n')}\n}\n`);
    console.log(`${year}: ${lines.length} days`);
}
