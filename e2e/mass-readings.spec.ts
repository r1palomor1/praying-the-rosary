/** T4.3.5: without the server, Daily Readings shows the passages of the Mass out of the Bible of the app. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { TODAY, expect, heavyUser, listenToReadings, readingsReader, startWithData, stored, takeOverSpeech, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const WORDS = {
    en: { note: /The official text could not be loaded\..*World English Bible/, psalmNote: /The official psalm could not be loaded\..*World English Bible/, again: 'Try again', source: 'Source: World English Bible', quick: 'Play All Daily Readings',
        books: ['Malachi', 'Psalm', 'Luke'], labels: ['3:1-4, 23-24', '25:4-5ab, 8-9, 10 and 14', '1:57-66'], psalm: 'Show me your ways', missing: /This text could not be loaded/, day: 'Test weekday' },
    es: { note: /El texto oficial no se pudo cargar\..*Santa Biblia libre/, psalmNote: /El salmo oficial no se pudo cargar\..*Santa Biblia libre/, again: 'Intentar de nuevo', source: 'Fuente: Santa Biblia libre', quick: 'Escuchar las Lecturas Diarias',
        books: ['Malaquías', 'Salmo', 'Lucas'], labels: ['3:1-4, 23-24', '25:4-5ab, 8-9, 10 y 14', '1:57-66'], psalm: 'tus caminos', missing: /Este texto no se pudo cargar/, day: 'Test weekday' },
};

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        /** The real Bible and the real list, and no server. */
        const open = async (page: Page, address = '/#/daily-readings', blocked = /\/api\/readings/) => {
            const context = page.context();
            await startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language }) });
            for (const kind of ['readings', 'bible']) {
                await context.route(new RegExp(`/${kind}/v1/.*\\.json$`), (route) => route.fulfill({ contentType: 'application/json', body: readFileSync(`public${new URL(route.request().url()).pathname}`, 'utf8') }));
            }
            await context.route(blocked, (route) => route.abort());
            await page.goto(address);
        };

        test('the passages of the day are there, and it says whose words they are', async ({ page }) => {
            await open(page);
            await expect(page.getByText(t.note)).toBeVisible();
            await expect(page.locator('.readings-part-book')).toHaveText(t.books);
            await expect(page.locator('.readings-part-open')).toHaveText(t.labels);
            await expect(page.getByRole('link', { name: t.source, exact: true })).toHaveAttribute('href', /ebible\.org/);
            await expect(listenToReadings(page)).toBeEnabled();
            await page.locator('.readings-part-open').nth(1).click();
            const text = readingsReader(page).locator('article');
            await expect(text).toContainText(t.psalm);
            await expect(text).not.toContainText(/\[|undefined/);
        });

        test('the voice reads them, and then the day counts as read. The number of the Alleluia stays free', async ({ page }) => {
            // The psalm was left in the official text, at a place behind the end of this one
            await open(page, '/#/progress');
            await page.evaluate((day) => localStorage.setItem(`dailyReadings_chunk_progress_${day}_usccb-1`, '9'), TODAY);
            await page.goto('/#/daily-readings');
            await listenToReadings(page).click();
            await expect.poll(async () => {
                await page.clock.runFor(5000);
                return stored(page, 'dailyReadings_history');
            }, { timeout: 20_000 }).toContain(TODAY);
            expect(await stored(page, `dailyReadings_completed_${TODAY}`)).toEqual(['usccb-0', 'usccb-1', 'usccb-3']);
        });

        test('quick play on the first screen reads them too', async ({ page }) => {
            await open(page, '/');
            const voice = await takeOverSpeech(page);
            await page.getByRole('button', { name: t.quick, exact: true }).click();
            await voice.finishUntil(language === 'en' ? /Malachi, 3/ : /Malaquías, 3/);
            expect(await voice.now()).toMatch(language === 'en' ? /Malachi, 3, verses 1 to 4, and 23 to 24/ : /Malaquías, 3, versículos 1 al 4, y 23 al 24/);
        });

        test('Try again brings the official text back', async ({ page, context }) => {
            await open(page);
            await expect(page.getByText(t.note)).toBeVisible();
            await context.unroute(/\/api\/readings/);
            await page.getByRole('button', { name: t.again, exact: true }).click();
            await expect(page.getByText(t.note)).toHaveCount(0);
            await expect(page.locator('.readings-part-open')).toHaveText(['1:1']);
        });

        test('a book that is not on the phone: only that reading is missing', async ({ page }) => {
            await open(page, undefined, /\/api\/readings|PSA\.json/);
            await expect(page.locator('.readings-part-open')).toHaveText([t.labels[0], t.labels[2]]);
            await expect(page.getByText(t.missing)).toHaveCount(1);
        });

        test('a source without a psalm: the psalm comes out of the Bible of the app', async ({ page, context }) => {
            await open(page, '/#/progress', /^$/);
            const readings = [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }, { title: 'Gospel', citation: 'Test 3:3', text: 'Invented gospel.' }];
            await context.route(/\/api\/readings/, (route) => route.fulfill({ headers: CORS, json: { title: 'Test day', readings, v2: { complete: false, source: { name: 'Vatican News', url: 'https://www.vaticannews.va/', copyright: '' }, readings: readings.map(() => ({ alternatives: [] })) } } }));
            await page.goto('/#/daily-readings');
            await expect(page.locator('.readings-part-open')).toHaveText(['1:1', t.labels[1], '3:3']);
            await expect(page.getByText(t.psalmNote)).toBeVisible();
        });
    });
}
