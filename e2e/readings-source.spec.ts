/** Phase 4.3: where the readings of the day come from, their copyright, and readings that can be read in place of others. */
import type { Page } from '@playwright/test';
import { expect, heavyUser, startWithData, takeOverSpeech, test } from './app';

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
    en: { source: 'Source', or: 'Or', playAll: 'Play All', card: 'Test 1, 1. 3' },
    es: { source: 'Fuente', or: 'O bien', playAll: 'Reproducir todo', card: 'Test 1:1, 3' },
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
                await expect(page.locator('.footer-scrollable')).not.toContainText(/KJV|BES|King James/);
            });
        }

        test('the answer of a server from before this phase still works', async ({ page }) => {
            await open(page, { title: 'Test day', readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }] });
            await expect(page.getByRole('link', { name: `${t.source}: USCCB`, exact: true })).toBeVisible();
            await expect(page.locator('.source-details-text')).toHaveCount(0);
            await page.getByText('Test 1:1').first().click();
            await expect(page.getByText('Invented reading.')).toBeVisible();
            await expect(page.locator('.other-reading')).toHaveCount(0);
        });

        test('another reading for the same place can be opened, and is not read aloud', async ({ page }) => {
            await open(page, dayWith('Test day', 'USCCB', 'https://bible.usccb.org/'));
            await page.getByText(t.card).first().click();
            const others = page.locator('.other-reading summary');
            await expect(others).toHaveText([`${t.or}: ${language === 'es' ? 'Test 2:2' : 'Test 2, 2'}`, t.or]);
            await expect(page.getByText('Invented other reading.')).toBeHidden();
            await others.first().click();
            await expect(page.getByText('Invented other reading.')).toBeVisible();
            await expect(page.getByText('Invented first reading.')).toBeVisible();

            const voice = await takeOverSpeech(page);
            await page.getByRole('button', { name: t.playAll, exact: true }).click();
            await voice.finishUntil(/Invented gospel/);
            const said = (await voice.said()).join(' ');
            expect(said).toContain('Invented first reading.');
            expect(said).not.toMatch(/other reading|third reading|Copyright/);
        });

        test('the title of the day', async ({ page, context }) => {
            const celebration = { title: 'Test feast', colour: 'white', rank: 'FEAST', rank_num: 2 };
            await context.route(/\/api\/liturgy/, (route) => route.fulfill({ json: { season: 'christmas', celebrations: [celebration] }, headers: CORS }));
            const title = page.locator('main, .readings-screen-wrapper').first();
            await open(page, dayWith('Domingo de prueba', 'USCCB', 'https://bible.usccb.org/'));
            await expect(title).toContainText('Domingo de prueba');
            await expect(title).not.toContainText(/(Feast of|Fiesta de) Domingo/);
        });
    });
}
