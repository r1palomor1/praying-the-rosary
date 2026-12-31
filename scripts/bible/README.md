# The Bible inside the app

`public/bible/v1/{en,es}` holds one file for each of the 73 books, and `index.json` with the edition, its date, the
SHA-256 of the package it was made from, and the size of each file.

| | Edition | At eBible.org | Rights |
|---|---|---|---|
| English | World English Bible (Catholic) | `eng-web-c` | public domain; the name is a trademark, so a changed text may not carry it |
| Spanish | Santa Biblia libre Latinoamericano | `spabll` | public domain; its publisher calls it a draft under review |

Neither is the text that is read at Mass.

**No word is ever corrected by hand**, not even a clear mistake. Report it to eBible.org, and import a newer edition.

## Import a newer edition

1. Download `https://ebible.org/Scriptures/<edition>_usfm.zip` for both editions, each into a folder of its own outside this
   project: `<folder>/<edition>/<edition>_usfm.zip`, unpacked in `<folder>/<edition>/usfm`.
2. `node scripts/bible/import-ebible.mjs <folder>`
3. `npm test`. `src/utils/bibleFiles.test.ts` checks the files.
4. Devices keep the files they have. So write the new ones to `v2`, here and in `src/services/bibleText.ts`.

## The plan "A Gospel every day"

`node scripts/bible/make-gospel-plan.mjs` makes `src/data/biblePlanGospel2027.json`. The dates in it are the feasts of
2027. Do not change a plan that people already follow: progress is saved by its day numbers. A plan for another year is a
new file and a new name in `src/utils/biblePlans.ts`, whose tests check that every verse is read.

## What a file looks like

```json
{ "id": "PSA", "name": "Psalms", "chapters": [{ "n": 23, "paragraphs": [
  { "kind": "heading", "verses": [{ "v": "", "t": "A Psalm by David." }] },
  { "kind": "poetry", "verses": [{ "v": "1", "t": "The LORD is my shepherd;\n\tI shall lack nothing." }] }
] }] }
```

- `kind` is `prose`, `poetry` or `heading`. A heading is the title of a psalm, who speaks in the Song of Songs, or a title in the text.
- `v` is empty where a verse goes on in another paragraph.
- In poetry, `\n` begins a new line and `\t` indents it.
- Esther and Daniel are the Greek forms, with the Catholic additions. In Esther, the edition puts them in square brackets.
- A few verses of Sirach have no text in either edition, so they are left out: 11:15-16, 16:15-16, 19:18-19, 22:9-10 and 26:19-27.
- Left out: footnotes, cross-references, introductions (also the prologue of Sirach), and "BOOK 1" to "BOOK 5" in the Psalms.
