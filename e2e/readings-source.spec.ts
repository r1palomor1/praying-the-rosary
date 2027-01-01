/** Phase 4.3: where the readings of the day come from, their copyright, and readings that can be read in place of others. */
import type { Page } from '@playwright/test';
import { expect, heavyUser, listenToReadings, readingsReader, startWithData, takeOverSpeech, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const NOTICE = 'Invented notice. Copyright © Invented Owner.';
const reading = (title: string, citation: string, text: string, alternatives: { citation: string; text: string }[] = []) => ({ title, citation, text, alternatives });
const dayWith = (title: string, name: string, url: string) => {
    const readings = [
        reading('Reading I', 'Test 1, 1. 3', 'Invented first reading.', [{ citation: 'Test 2, 2', text: 'Invented other reading.' }, { citation: '', text: 'Invented third reading.' }]),
        reading('Gospel', 'Test 3, 3', 'Invented gospel.'),
    ];
    return { title, readings: readings.map(({ title: name, citation, text }) => ({ title: name, citation, text })), v2: { source: { name, url, copyright: NOTICE }, readings } };
};
const WORDS = {
    en: { source: 'Source', or: 'Or', card: 'Test 1, 1. 3' },
    es: { source: 'Fuente', or: 'O bien', card: 'Test 1:1, 3' },
};
const open = async (page: Page, json: unknown) => {
    await page.context().route(/\/api\/readings/, (route) => route.fulfill({ json, headers: CORS }));
    await page.goto('/#/daily-readings');
};

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        test.beforeEach(({ context }) => startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language }) }));

        for (const [name, url] of [['USCCB', 'https://bible.usccb.org/bible/readings/122326.cfm'], ['Evangelizo', 'https://dailygospel.org/AM/gospel'], ['Vatican News', 'https://www.vaticannews.va/en/word-of-the-day/2026/12/23.html']]) {
            test(`names ${name} as the source, with a link and the copyright`, async ({ page }) => {
                await open(page, dayWith('Test day', name, url));
                await expect(page.getByRole('link', { name: `${t.source}: ${name}`, exact: true })).toHaveAttribute('href', url);
                await expect(page.getByText(NOTICE)).toBeVisible();
                await expect(page.locator('.readings-end')).not.toContainText(/KJV|BES|King James/);
            });
        }

        test('the answer of a server from before this phase still works', async ({ page }) => {
            await open(page, { title: 'Test day', readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }] });
            await expect(page.getByRole('link', { name: `${t.source}: USCCB`, exact: true })).toBeVisible();
            await expect(page.locator('.readings-copyright')).toHaveCount(0);
            await page.locator('.readings-part-open').first().click();
            await expect(readingsReader(page).getByText('Invented reading.')).toBeVisible();
            await expect(page.locator('.part-other')).toHaveCount(0);
        });

        test('another reading for the same place can be opened, and is not read aloud', async ({ page }) => {
            await open(page, dayWith('Test day', 'USCCB', 'https://bible.usccb.org/'));
            await page.locator('.readings-part-open').first().click();
            await expect(readingsReader(page).getByRole('heading', { name: t.card })).toBeVisible();
            const others = page.locator('.part-other summary');
            await expect(others).toHaveText([`${t.or}: ${language === 'es' ? 'Test 2:2' : 'Test 2, 2'}`, t.or]);
            await expect(page.getByText('Invented other reading.')).toBeHidden();
            await others.first().click();
            await expect(page.getByText('Invented other reading.')).toBeVisible();
            await expect(readingsReader(page).getByText('Invented first reading.')).toBeVisible();
            await page.keyboard.press('Escape');

            const voice = await takeOverSpeech(page);
            await listenToReadings(page).click();
            await voice.finishUntil(/Invented gospel/);
            const said = (await voice.said()).join(' ');
            expect(said).toContain('Invented first reading.');
            expect(said).not.toMatch(/other reading|third reading|Copyright/);
        });

        test('the title is the name of the day, and not what the source calls it', async ({ page, context }) => {
            const title = page.locator('.readings-day-title');
            await open(page, dayWith('Domingo de prueba', 'USCCB', 'https://bible.usccb.org/'));
            await expect(title).toHaveText(language === 'es' ? 'Miércoles de la cuarta semana de Adviento' : 'Wednesday of the Fourth Week of Advent');
            // In a year without a calendar the source knows it
            await context.clock.setSystemTime('2029-01-07T09:00:00-06:00');
            await page.reload();
            await expect(title).toHaveText('Domingo de prueba');
        });
    });
}

/** Asked for by the owner on December 27, 2026. */
for (const language of ['en', 'es'] as const) {
    test.describe(`what is said of a reading, ${language}`, () => {
        const PLAYS: [name: string, address: string, button: string | RegExp, last: RegExp, said: string[]][] = language === 'es' ? [
            ['the whole day', '/#/daily-readings', /^Escuchar · /, /Invented gospel/, ['Primera Lectura', 'Hechos, 6, versículos 8 al 10, y capítulo 7, versículos 54 al 60', 'Invented first reading.', 'Evangelio', 'Lucas, 1, versículos 39 al 45', 'Invented gospel.']],
            ['one reading', '/#/daily-readings', /^Escuchar: Primera/, /Invented first/, ['Primera Lectura', 'Hechos, 6, versículos 8 al 10, y capítulo 7, versículos 54 al 60', 'Invented first reading.']],
            ['quick play on Home', '/', 'Escuchar las Lecturas Diarias', /Invented gospel/, ['Primera Lectura', 'Hechos, 6, versículos 8 al 10, y capítulo 7, versículos 54 al 60', 'Invented first reading.', 'Evangelio', 'Lucas, 1, versículos 39 al 45', 'Invented gospel.']],
        ] : [
            ['the whole day', '/#/daily-readings', /^Listen · /, /Invented gospel/, ['First Reading', 'Acts, 6, verses 8 to 10, and chapter 7, verses 54 to 59', 'Invented first reading.', 'Gospel', 'Luke, 1, verses 39 to 45', 'Invented gospel.']],
            ['one reading', '/#/daily-readings', /^Listen: First/, /Invented first/, ['First Reading', 'Acts, 6, verses 8 to 10, and chapter 7, verses 54 to 59', 'Invented first reading.']],
            ['quick play on Home', '/', 'Play All Daily Readings', /Invented gospel/, ['First Reading', 'Acts, 6, verses 8 to 10, and chapter 7, verses 54 to 59', 'Invented first reading.', 'Gospel', 'Luke, 1, verses 39 to 45', 'Invented gospel.']],
        ];
        const dayName = language === 'es' ? 'Miércoles de la cuarta semana de Adviento' : 'Wednesday of the Fourth Week of Advent';
        for (const [name, address, button, last, expected] of PLAYS) {
            test(`${name}: the book, the chapter and the verses are said before the text`, async ({ page }) => {
                await startWithData(page.context(), { rosary_settings: JSON.stringify({ language }) }); // Nothing of the day is read yet
                const readings = language === 'es'
                    ? [{ title: 'Primera Lectura', citation: 'Hechos 6, 8-10; 7, 54-60', text: 'Invented first reading.' }, { title: 'Evangelio', citation: 'Lucas 1, 39-45', text: 'Invented gospel.' }]
                    : [{ title: 'Reading I', citation: 'Acts 6:8-10; 7:54-59', text: 'Invented first reading.' }, { title: 'Gospel', citation: 'Luke 1:39-45', text: 'Invented gospel.' }];
                await page.context().route(/\/api\/readings/, (route) => route.fulfill({ json: { title: 'Test day', readings }, headers: CORS }));
                await page.goto(address);
                const voice = await takeOverSpeech(page);
                await page.getByRole('button', { name: button, exact: true }).first().click();
                await expect.poll(() => voice.now()).toBeTruthy();
                await voice.finishUntil(last);
                expect((await voice.said()).filter((words) => words !== dayName)).toEqual(expected);
            });
        }
    });
}
