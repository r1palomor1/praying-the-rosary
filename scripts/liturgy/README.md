# The calendar of the Church

`public/liturgy/v1/{year}.{en,es}.json` holds the day of the Church for every day, as the dioceses of the United States keep
it: name, season, week, colour, rank, and what else can be remembered that day. The app reads them in
`src/services/churchCalendar.ts`, the server in `api/liturgy.js`. They come with the app, so they need no internet.

The days are from [romcal](https://github.com/romcal/romcal) (MIT, `licence.txt`), version 3.0.0-dev.119, with
`@romcal/calendar.united-states`. Both are only needed here, and not in the app. Names that are missing, wrong or too long
there are in `names.mjs`.

The season, its dates and its colour are also calculated from Easter (`src/utils/churchYear.js`). The app uses this at
once, and it is all that it has in a year without a file.

## Add a year

The app has 2026 to 2028. **Add 2029 in the autumn of 2028 at the latest**: in November 2028 a person can already look at
the next year.

1. `node scripts/liturgy/generate-calendar.mjs 2029`
2. Set `LAST_YEAR` in `src/services/churchCalendar.ts` **and** in `api/liturgy.js`.
3. Add the year in `src/services/churchCalendar.test.ts`, and run `npm test`.
4. Compare the year with the calendar of a diocese, day by day for Sundays, feasts and colours. The library is a
   development version and has mistakes: see below.
5. Every name must fit in two lines at the top of Home on a phone, or the page moves when it arrives.

## What is corrected

- **June 24, 2028**: the library forgets the Nativity of John the Baptist, because the Immaculate Heart of Mary falls on it.
- **The Immaculate Heart of Mary on another memorial** (June 5, 2027, Saint Boniface): both are free, and the day is a
  plain Saturday. This is the rule of the Notification of December 8, 1998.
- **Lent and the octave of Christmas**: a memorial is only remembered, in the colour of the day.
- Holy Saturday has the white of its night. Gaudete and Laetare Sunday are rose.
- January 22 (on a Sunday: January 23) is the Day of Prayer for the unborn, in violet. Thanksgiving Day, Independence Day
  and Saint John Henry Newman are added, which the library does not have.

## What to know

- **The Ascension** is on Sunday, as in most dioceses. On the Thursday it is named under "Also today". Our list of readings
  (`scripts/readings`) has the readings of the Ascension on that Thursday too.
- 2027 was compared with the calendar of the Diocese of Sacramento on January 1, 2027. 2026 and 2028 follow the same rules
  and were not compared day by day.
- A diocese and a parish have their own feasts, such as their patron. They are not here.
