# Which passages are read at Mass

`public/readings/v1/{year}.json` holds the citations of each day, and no text. When the official text cannot be loaded, the
app shows these passages out of its own Bible (`src/services/massReadings.ts`).

The list is from [cpbjr/catholic-readings-api](https://github.com/cpbjr/catholic-readings-api) (MIT, `licence.txt`), commit
`b6bbaa7` of November 24, 2026. It follows the calendar of the United States.

## Add a year

The app has 2026 and 2027. **From October 1, look whether the next year is there.** The daily check (T4.1.5) must warn when it is missing.

1. Clone the list into a folder outside this project, and look for its `readings/<year>`.
2. In `import-citations.mjs`, add the Easter Vigil of that year to `VIGILS`: the list has only four of its readings.
3. `node scripts/readings/import-citations.mjs <folder> <year>`. It stops at a citation that it cannot read; put it into `SLIPS`.
4. Add the year to `YEARS` in `src/services/massReadings.test.ts`, and run `npm test`. It opens every passage in both languages.

## The numbers of the verses

The Mass in the United States counts some verses otherwise than our two Bibles. The title of many psalms is verse 1, so
"Psalm 67:2-3" is 67:1-2 in our Bible. `parseMassCitation` in `src/utils/bibleRefs.js` knows these places. Without it a
wrong verse would be shown, and nothing would say so. It was compared with the texts of real days on December 31, 2026.

- Letters such as "8b" are parts of a verse. The whole verse is shown, and only once.
- "Matthew 4:12-23 or 4:12-17": the longer form is taken.
