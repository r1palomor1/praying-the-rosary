/** Phase 4.4, T4.4.5: Daily Readings always shows something, and says what it is. */
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page, Route } from '@playwright/test';
import { TODAY, expect, heavyUser, inventBible, listenToBible, listenToReadings, readingParts, readingsReader, startWithData, stored, takeOverSpeech, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const WORDS = {
    en: { slow: /^The source is slow to answer\./, missing: /^The readings could not be loaded/, ours: /^The official text could not be loaded/, popes: 'The words of the Popes could not be loaded.', copy: /^The source does not answer\. This is the copy saved today, \d+:\d\d/, again: 'Try again', usccb: 'Open at USCCB',
        page: 'https://bible.usccb.org/bible/readings/122326.cfm', yesterday: /^Yesterday, Tuesday, December 22, read$/, today: /^Today, Wednesday, December 23$/, tomorrow: /^Tomorrow, Thursday, December 24$/, back: 'Back to today', gospel: /^Only the Gospel · 1 min$/,
        listen: /^Listen · \d+ min$/, goOn: /^Go on · \d+ min$/, pause: 'Pause', close: 'Close', next: 'Read, on to Gospel', read: 'Mark as Read', quick: 'Play All Daily Readings', stop: 'Stop Daily Readings', home: 'Back', done: 'Completed', toToday: 'On to today’s readings', stopBar: 'Stop and close',
        names: ['Tuesday of the Fourth Week of Advent', 'Wednesday of the Fourth Week of Advent', 'Thursday of the Fourth Week of Advent', 'All Souls’ Day'] },
    es: { slow: /^La fuente tarda en responder\./, missing: /^Las lecturas no se pudieron cargar/, ours: /^El texto oficial no se pudo cargar/, popes: 'Las palabras de los Papas no se pudieron cargar.', copy: /^La fuente no responde\. Esta es la copia guardada hoy, \d+:\d\d/, again: 'Intentar de nuevo', usccb: 'Abrir en USCCB',
        page: 'https://bible.usccb.org/es/bible/lecturas/122326.cfm', yesterday: /^Ayer, martes, 22 de diciembre, leído$/, today: /^Hoy, miércoles, 23 de diciembre$/, tomorrow: /^Mañana, jueves, 24 de diciembre$/, back: 'Volver a hoy', gospel: /^Solo el Evangelio · 1 min$/,
        listen: /^Escuchar · \d+ min$/, goOn: /^Seguir · \d+ min$/, pause: 'Pausar', close: 'Cerrar', next: 'Leído, seguir con Evangelio', read: 'Marcar como leído', quick: 'Escuchar las Lecturas Diarias', stop: 'Detener las Lecturas Diarias', home: 'Volver', done: 'Completado', toToday: 'Ir a las lecturas de hoy', stopBar: 'Detener y cerrar',
        names: ['Martes de la cuarta semana de Adviento', 'Miércoles de la cuarta semana de Adviento', 'Jueves de la cuarta semana de Adviento', 'Todos los Fieles Difuntos'] },
};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.locator('.readings-day-title');
const bar = (page: Page) => page.locator('.readings-bar').last();

/** "2026-12-23" in the address of the server. */
const dayAsked = (route: Route) => new URL(route.request().url()).searchParams.get('date') ?? '';
const long = (name: string) => Array.from({ length: 30 }, (_, index) => `Invented ${name} ${index + 1}. Some more words of it, so that the line is long enough for the page.`).join('\n');
const dayOf = (date: string, language: string) => {
    const readings = [
        { title: language === 'es' ? 'Primera Lectura' : 'Reading I', citation: 'Test 1:1', text: long('first') },
        { title: language === 'es' ? 'Evangelio' : 'Gospel', citation: 'Test 3:3', text: 'Invented gospel.' },
    ];
    return { title: `Test day ${date}`, readings, v2: { complete: true, source: { name: 'USCCB', url: 'https://bible.usccb.org/', copyright: 'Invented notice.' }, readings: readings.map(() => ({ alternatives: [] })) } };
};

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        const start = async (context: BrowserContext) => {
            const nothingToday = Object.entries(heavyUser).filter(([key]) => !key.startsWith('dailyReadings_'));
            await startWithData(context, { ...Object.fromEntries(nothingToday), rosary_settings: JSON.stringify({ language }), dailyReadings_history: '["2026-12-20","2026-12-22"]' });
            await context.route(/\/api\/readings/, (route) => route.fulfill({ headers: CORS, json: dayOf(dayAsked(route), language) }));
            await context.route(/\/api\/vatican-reflection/, (route) => route.fulfill({ headers: CORS, json: { reflection: { title: 'Invented Popes', content: 'Invented words of a Pope.' } } }));
        };
        test.beforeEach(({ context }) => start(context));
        const open = async (page: Page) => {
            await page.goto('/#/daily-readings');
            await expect(readingParts(page)).toHaveCount(3);
        };

        for (const official of [true, false]) for (const popes of [true, false]) for (const bible of [true, false]) {
            const state = `official text ${official ? 'there' : 'missing'}, words of the Popes ${popes ? 'there' : 'missing'}, own Bible ${bible ? 'there' : 'missing'}`;
            test(state, async ({ page, context }) => {
                if (!official) await context.route(/\/api\/readings/, (route) => route.abort());
                if (!popes) await context.route(/\/api\/vatican-reflection/, (route) => route.fulfill({ status: 500, json: { error: 'x' }, headers: CORS }));
                if (bible) for (const kind of ['readings', 'bible']) await context.route(new RegExp(`/${kind}/v1/.*\\.json$`), (route) => route.fulfill({ contentType: 'application/json', body: readFileSync(`public${new URL(route.request().url()).pathname}`, 'utf8') }));
                await page.goto('/#/daily-readings');
                // Our Bible has the first reading, the psalm and the Gospel
                const readings = official ? 2 : bible ? 3 : 0;
                await expect(readingParts(page)).toHaveCount(readings + (popes ? 1 : 0));
                await expect(page.locator('.ui-skeleton')).toHaveCount(0);
                await expect(page.getByText(t.missing)).toHaveCount(!official && !bible ? 1 : 0);
                await expect(page.getByText(t.ours)).toHaveCount(!official && bible ? 1 : 0);
                // One message is enough when nothing at all came from the internet
                await expect(page.getByText(t.popes)).toHaveCount(official && !popes ? 1 : 0);
                await expect(button(page, t.again)).toHaveCount(official && popes ? 0 : 1);
                if (!official) await expect(page.getByRole('link', { name: t.usccb })).toHaveAttribute('href', t.page);
                if (official || bible || popes) await expect(listenToReadings(page)).toBeEnabled();
                else await expect(listenToReadings(page)).toBeDisabled();
            });
        }

        test('a day that was seen is there without internet, and it says so', async ({ page, context }) => {
            await open(page);
            await expect(page.getByText(t.copy)).toHaveCount(0);
            let isDown = true;
            await context.route(/\/api\/(readings|vatican-reflection)/, (route) => (isDown ? route.abort() : route.fallback()));
            await page.reload();
            await expect(page.getByText(t.copy)).toBeVisible();
            await expect(readingParts(page)).toHaveCount(3);
            await expect(title(page)).toHaveText(t.names[1]);
            await page.locator('.readings-part-open').first().click();
            await expect(readingsReader(page).getByText(/^Invented first 1\./)).toBeVisible();
            await readingsReader(page).getByRole('button', { name: t.close, exact: true }).click();
            isDown = false;
            await button(page, t.again).click();
            await expect(page.getByText(t.copy)).toHaveCount(0);
            await expect(readingParts(page)).toHaveCount(3);
            expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /copy|saved.*reading/i.test(key))), 'the copies are not data of the person').toEqual([]);
        });

        test('a slow answer does not replace the day that was chosen after it', async ({ page, context }) => {
            const late: Route[] = [];
            await context.route(/\/api\/readings/, (route) => (dayAsked(route) === '122326' ? late.push(route) : route.fallback()));
            await page.goto('/#/daily-readings');
            await expect.poll(() => late.length).toBeGreaterThan(0);
            await button(page, t.tomorrow).click();
            await expect(title(page)).toHaveText(t.names[2]);
            for (const route of late) await route.fallback().catch(() => {}); // The app does not wait for it any more
            await page.waitForTimeout(400);
            await expect(title(page)).toHaveText(t.names[2]);
        });

        test('a server that is slow: the play button on Home begins, and the words of the Popes follow', async ({ page, context }) => {
            const late: Route[] = [];
            await context.route(/\/api\/(readings|vatican-reflection)/, (route) => void late.push(route));
            for (const kind of ['readings', 'bible']) await context.route(new RegExp(`/${kind}/v1/.*\\.json$`), (route) => route.fulfill({ contentType: 'application/json', body: readFileSync(`public${new URL(route.request().url()).pathname}`, 'utf8') }));
            await page.goto('/');
            const voice = await takeOverSpeech(page);
            await button(page, t.quick).click();
            await expect(button(page, t.stop)).toBeVisible({ timeout: 8_000 });
            for (const route of late) await route.fallback();
            await page.waitForTimeout(300);
            // The real passages have more than the 30 phrases that it finishes at once
            for (let more = 0; more < 3; more++) await voice.finishUntil(/Invented words of a Pope/);
            expect(await voice.now()).toMatch(/Invented words of a Pope/);
            expect(await stored(page, 'dailyReadings_history')).toEqual(['2026-12-20', '2026-12-22']);
            await voice.finish();
            await expect.poll(async () => [await stored(page, 'dailyReadings_history'), await stored(page, `dailyReadings_completed_${TODAY}`)]).toEqual([['2026-12-20', '2026-12-22', TODAY], expect.arrayContaining(['reflection'])]);
        });

        test('a server that is slow: our Bible after a few seconds, and the official text when nobody reads', async ({ page, context }) => {
            const late: Route[] = [];
            await context.route(/\/api\/readings/, (route) => void late.push(route));
            for (const kind of ['readings', 'bible']) await context.route(new RegExp(`/${kind}/v1/.*\\.json$`), (route) => route.fulfill({ contentType: 'application/json', body: readFileSync(`public${new URL(route.request().url()).pathname}`, 'utf8') }));
            await page.goto('/#/daily-readings');
            await expect(page.getByText(t.slow)).toBeVisible({ timeout: 8_000 });
            await expect(readingParts(page)).toHaveCount(4);
            await expect(page.getByText(t.ours)).toHaveCount(0);
            await expect(button(page, t.again)).toHaveCount(0);

            // The words do not change under someone who reads
            await page.locator('.readings-part-open').first().click();
            const words = await readingsReader(page).locator('.part-reader-text').innerText();
            for (const route of late) await route.fallback();
            await page.waitForTimeout(600);
            expect(await readingsReader(page).locator('.part-reader-text').innerText()).toBe(words);
            await readingsReader(page).getByRole('button', { name: t.close, exact: true }).click();
            await expect(title(page)).toHaveText(t.names[1]);
            await expect(readingParts(page)).toHaveCount(3);
            await expect(page.getByText(t.slow)).toHaveCount(0);
        });

        test('one tap to yesterday, today and tomorrow, and the calendar ends where the texts end', async ({ page }) => {
            await open(page);
            await expect(button(page, t.today)).toHaveAttribute('aria-current', 'date');
            await button(page, t.yesterday).click();
            await expect(title(page)).toHaveText(t.names[0]);
            await expect(page.getByText(t.done, { exact: true })).toBeVisible();
            await button(page, t.toToday).click();
            await expect(title(page)).toHaveText(t.names[1]);
            await button(page, t.tomorrow).click();
            await expect(title(page)).toHaveText(t.names[2]);
            const picker = page.locator('.date-strip input');
            await expect(picker).toHaveAttribute('max', '2027-01-20');
            await picker.fill('2026-11-02');
            await expect(title(page)).toHaveText(t.names[3]);
            await expect(page.locator('.date-strip-day[aria-current]')).toHaveText(/2$/);
            await button(page, t.back).click();
            await expect(title(page)).toHaveText(t.names[1]);
            for (const box of await page.locator('.date-strip-day').evaluateAll((days) => days.map((day) => day.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
        });

        test('only the Gospel, for a day with little time', async ({ page }) => {
            await open(page);
            const voice = await takeOverSpeech(page);
            await button(page, t.gospel).click();
            await voice.finishUntil(/Invented gospel/);
            await expect(bar(page)).toContainText(/Gospel|Evangelio/);
            await voice.finish();
            await expect(page.locator('.readings-bar')).toHaveCount(0);
            expect(await stored(page, `dailyReadings_completed_${TODAY}`)).toEqual(['usccb-1']);
            expect((await voice.said()).join(' ')).not.toContain('Invented first');
            await expect(button(page, t.gospel)).toHaveCount(0);
            await expect(listenToReadings(page)).toHaveText(t.goOn);
        });

        test.describe('a tap on a button that listens shows the card that is read', () => {
            /** All of the card, and the audio bar does not cover it. */
            const isSeen = (page: Page, card: number) => expect.poll(async () => {
                const box = (await readingParts(page).nth(card).boundingBox())!;
                const end = (await bar(page).boundingBox())!.y;
                return box.y >= 0 && box.y + box.height <= end;
            }).toBe(true);
            const place = (page: Page) => page.evaluate(() => window.scrollY);
            const isCalm = async (page: Page) => {
                let before = -1;
                await expect.poll(async () => { const now = await place(page); const same = now === before; before = now; return same; }, { intervals: [150] }).toBe(true);
            };
            // A small phone: no card is seen as a whole at first
            test.use({ viewport: { width: 360, height: 560 } });

            test('only the Gospel, and the page does not move by itself later', async ({ page }) => {
                await open(page);
                const voice = await takeOverSpeech(page);
                await button(page, t.gospel).click();
                await isSeen(page, 1);
                await expect(readingParts(page).nth(1)).toHaveClass(/is-spoken/);
                await isCalm(page);
                await page.evaluate(() => window.scrollTo({ top: 0 }));
                await voice.finish();
                expect(await place(page)).toBe(0);
            });

            test('the large button: Listen, and Go on after a pause', async ({ page }) => {
                await open(page);
                const voice = await takeOverSpeech(page);
                await listenToReadings(page).click();
                await isSeen(page, 0);
                // Another card is begun with its own button
                await readingParts(page).nth(1).locator('.readings-part-listen').click();
                await voice.finishUntil(/Invented gospel/);
                await isCalm(page);
                await page.evaluate(() => window.scrollTo({ top: 0 }));
                await listenToReadings(page).click();
                await page.waitForTimeout(400);
                expect(await place(page), 'a pause does not move the page').toBe(0);
                await listenToReadings(page).click();
                await isSeen(page, 1);
            });

            test('a card that is seen as a whole stays where it is', async ({ page }) => {
                await page.setViewportSize({ width: 375, height: 1400 });
                await open(page);
                await takeOverSpeech(page);
                await button(page, t.gospel).click();
                await expect(readingParts(page).nth(1)).toHaveClass(/is-spoken/);
                await page.waitForTimeout(400);
                expect(await place(page)).toBe(0);
            });
        });

        test('the reader goes along with the voice, and an interrupted line is not passed over', async ({ page }) => {
            await open(page);
            await expect(listenToReadings(page)).toHaveText(t.listen);
            const voice = await takeOverSpeech(page);
            await page.locator('.readings-part-open').first().click();
            await readingsReader(page).getByRole('button', { name: t.listen.source.startsWith('^L') ? 'Listen' : 'Escuchar', exact: true }).click();
            await voice.finishUntil(/Invented first 1\./);
            for (let line = 0; line < 12; line++) await voice.finish();
            const said = readingsReader(page).locator('.is-said');
            const now = (await voice.now())!;
            await expect(said.first()).toBeInViewport();
            expect(now.startsWith((await said.first().innerText()).trim().slice(0, 20))).toBe(true);

            await bar(page).getByRole('button', { name: t.pause }).click();
            await readingsReader(page).getByRole('button', { name: t.close, exact: true }).click();
            await bar(page).getByRole('button', { name: t.stopBar }).click();
            await page.reload();
            await expect(listenToReadings(page)).toHaveText(t.goOn);
            const again = await takeOverSpeech(page);
            await listenToReadings(page).click();
            await expect.poll(() => again.now()).toBe(now);
        });

        test('read with the eyes: one button to the next reading, and the day is read', async ({ page }) => {
            await open(page);
            await page.locator('.readings-part-open').first().click();
            const reader = readingsReader(page);
            await reader.getByRole('button', { name: t.next }).click();
            await expect(reader.getByText('Invented gospel.')).toBeVisible();
            await reader.getByRole('button', { name: /Invented Popes$/ }).click();
            await reader.getByRole('button', { name: t.read }).click();
            await expect(reader).toHaveCount(0);
            await expect(page.getByText(t.done, { exact: true })).toBeVisible();
            expect(await stored(page, 'dailyReadings_history')).toEqual(['2026-12-20', '2026-12-22', TODAY]);
        });

        test('from Home into the page and back: the voice goes on, and both show the same', async ({ page }) => {
            await page.goto('/#/prayer-selection');
            const voice = await takeOverSpeech(page);
            await button(page, t.quick).click();
            await voice.finishUntil(/Invented first 1\./);
            await page.evaluate(() => { window.location.hash = '#/daily-readings'; });
            await expect(listenToReadings(page)).toHaveText(t.pause);
            await expect(readingParts(page).first()).toHaveClass(/is-spoken/);
            await voice.finish();
            expect(await voice.now()).toContain('Invented first 2.');
            await button(page, t.home).click();
            await button(page, t.stop).click();
            expect(await voice.now()).toBeNull();
            await expect(button(page, t.quick)).toBeVisible();
        });

        test('the Bible begins: the readings wait, and only one voice speaks', async ({ page, context }) => {
            await inventBible(context);
            await open(page);
            const voice = await takeOverSpeech(page);
            await listenToReadings(page).click();
            await expect.poll(() => voice.now()).toBeTruthy();
            await page.evaluate(() => { window.location.hash = '#/bible-in-year'; });
            await listenToBible(page).click();
            await expect.poll(async () => (await voice.now()) ?? '').not.toContain(t.names[1]);
            expect(await voice.atOnce()).toBe(0);
            await page.evaluate(() => { window.location.hash = '#/daily-readings'; });
            await expect(listenToReadings(page)).toHaveText(t.goOn);
        });
    });
}
