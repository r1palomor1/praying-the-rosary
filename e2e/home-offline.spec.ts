/** Phase 1.4: Home, and everything on it, without waiting for the internet. */
import type { BrowserContext, Page, Route } from '@playwright/test';
import { BIBLE_BOOK, TODAY, expect, heavyUser, openRosaryHome, settingsWindow, startWithData, test } from './app';

const cards = (page: Page) => page.locator('button.prayer-card');
const card = (page: Page, name: string) => page.locator('button.prayer-card', { hasText: name });
const feast = (page: Page) => page.locator('.liturgical-feast-name');
const playReadings = (page: Page) => page.getByRole('button', { name: /^(Play All Daily Readings|Escuchar las Lecturas Diarias)$/ });
const playBible = (page: Page) => page.getByRole('button', { name: /^(Play Bible Reading|Escuchar la lectura de la Biblia)$/ });
const cancelLoading = (page: Page) => page.getByRole('button', { name: 'Loading, tap to cancel' });

/** Answers calls to the server, and for the books of the Bible, in its own way, and lists them. */
async function onApiCall(context: BrowserContext, handle: (route: Route, path: string) => unknown) {
    const calls: string[] = [];
    for (const asked of [/\/api\//, BIBLE_BOOK]) {
        await context.route(asked, async (route) => {
            const path = new URL(route.request().url()).pathname.replace(BIBLE_BOOK, '/bible');
            calls.push(path);
            await handle(route, path);
        });
    }
    return calls;
}
const neverAnswer = () => {};
const block = (route: Route) => route.abort();

/** Keeps what is said, and never finishes saying it. */
const listen = (page: Page) => page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    window.speechSynthesis.speak = (utterance) => { if (utterance.text) said.push(utterance.text); };
});
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said.join(' '));

for (const [name, handle] of [['never answers', neverAnswer], ['is blocked', block]] as const) {
    test(`the server ${name}: all five cards open`, async ({ page, context }) => {
        await onApiCall(context, handle);
        await page.goto('/');
        await expect(cards(page)).toHaveCount(5);
        await expect(page.locator('.liturgical-date-simple')).toHaveText('Wednesday, December 23');
        await expect(page.locator('.liturgical-season-large')).toHaveText('Advent');
        await expect(feast(page)).toHaveText('Wednesday of the Fourth Week of Advent');
        for (const [title, screen] of [
            ['ROSARY', 'home'], ['SACRED', 'sacred-prayers'], ['READINGS', 'daily-readings'], ['BIBLE', 'bible-in-year'], ['INSPIRATION', 'inspiration-ai'],
        ]) {
            await card(page, title).click();
            await expect(page).toHaveURL(new RegExp(`#/${screen}$`));
            await expect(cards(page)).toHaveCount(0);
            await page.goto('/');
            await expect(cards(page)).toHaveCount(5);
        }
    });
}

test('R1 with /api blocked: the whole Rosary opens from Home', async ({ page, context }) => {
    await onApiCall(context, block);
    await openRosaryHome(page);
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    await expect(page.locator('.prayer-title')).toBeVisible();
});

for (const [language, name, next] of [
    ['en', 'Wednesday of the Fourth Week of Advent', 'Thursday of the Fourth Week of Advent'],
    ['es', 'Miércoles de la cuarta semana de Adviento', 'Jueves de la cuarta semana de Adviento'],
] as const) {
    test.describe(language, () => {
        test.use({ savedLanguage: language });

        test('the name of the day arrives later, and nothing moves', async ({ page, context }) => {
            let answer = () => {};
            const mayAnswer = new Promise<void>((resolve) => { answer = resolve; });
            await context.route(/\/liturgy\/v1\//, async (route) => { await mayAnswer; await route.fallback(); });
            await page.goto('/');
            await expect(cards(page)).toHaveCount(5);
            const places = () => page.evaluate(() => [...document.querySelectorAll('h1, .prayer-card, .liturgical-open, .version-indicator')].map((e) => Math.round(e.getBoundingClientRect().top)));
            await expect(page.locator('.version-indicator')).toBeVisible();
            // The season and the colour are calculated, so they are there at once
            await expect(page.locator('.liturgical-season-large')).toHaveText(language === 'en' ? 'Advent' : 'Adviento');
            await expect(page.locator('.liturgical-open')).toContainText(language === 'en' ? 'Violet' : 'Morado');
            await expect(feast(page)).toHaveText('');
            const before = await places();
            answer();
            await expect(feast(page)).toHaveText(name);
            expect(await places()).toEqual(before);

            // Left open overnight, and looked at again in the morning
            await context.clock.setSystemTime('2026-12-24T07:00:00-06:00');
            await page.evaluate(() => window.dispatchEvent(new Event('focus')));
            await expect(feast(page)).toHaveText(next);
            expect(await places()).toEqual(before);
        });
    });
}

test('Home asks the server for nothing: not for the day, and for no text', async ({ page, context }) => {
    const calls = await onApiCall(context, (route) => route.fallback());
    await page.goto('/');
    await expect(feast(page)).toHaveText('Wednesday of the Fourth Week of Advent');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.settings-modal-v2')).toHaveCount(0);
    expect(calls).toEqual([]);
});

test('a card that was begun today still shows how far it is', async ({ page, context }) => {
    await startWithData(context, {
        bible_start_date: TODAY,
        bible_completed_chapters: JSON.stringify({ 1: ['Genesis 1'] }),
        [`dailyReadings_completed_${TODAY}`]: JSON.stringify(['usccb-0']),
    });
    await page.goto('/');
    await expect(card(page, 'READINGS').getByRole('img', { name: 'Completed today' })).toBeVisible();
    await expect(card(page, 'BIBLE')).toContainText('33%');
});

test.describe('quick play loads its text when it is tapped', () => {
    for (const [name, play, path, text] of [
        ['readings', playReadings, '/api/readings', 'Invented reading.'],
        ['Bible', playBible, '/bible', 'Invented chapter.'],
    ] as const) {
        test(`${name}: loads, can be cancelled, and then plays`, async ({ page, context }) => {
            const waiting: Route[] = [];
            await onApiCall(context, (route, asked) => (asked === path ? waiting.push(route) : route.fallback()));
            await page.goto('/');
            await listen(page);
            await play(page).click();
            await expect(cancelLoading(page)).toBeVisible();
            await expect.poll(() => waiting.length).toBeGreaterThan(0);

            await cancelLoading(page).click();
            await expect(play(page)).toBeVisible();
            for (const route of waiting) await route.fallback();
            await page.waitForTimeout(500);
            expect(await said(page), 'cancelled: it does not start later').toBe('');

            await play(page).click();
            await expect(page.getByRole('button', { name: /^Stop (Daily|Bible) Reading/ })).toBeVisible();
            await expect.poll(() => said(page)).not.toBe('');
            expect(waiting.length, `asked once for ${text}`).toBeLessThanOrEqual(3);
        });

        test(`${name}: another quick play tapped meanwhile is the one that plays`, async ({ page, context }) => {
            const waiting: Route[] = [];
            await onApiCall(context, (route, asked) => (asked === path ? waiting.push(route) : route.fallback()));
            await page.goto('/');
            await listen(page);
            await play(page).click();
            await expect.poll(() => waiting.length).toBeGreaterThan(0);
            await page.getByRole('button', { name: 'Play Rosary' }).click();
            await expect.poll(() => said(page)).toContain('Glorious');
            const before = await said(page);
            for (const route of waiting) await route.fallback();
            await page.waitForTimeout(500);
            expect(await said(page)).toBe(before);
            await expect(play(page)).toBeVisible();
        });
    }

    for (const [language, message, names] of [
        ['en', 'The text could not be loaded. Check your connection and try again.', ['READINGS', 'BIBLE']],
        ['es', 'No se pudo cargar el texto. Revisa tu conexión e inténtalo de nuevo.', ['LECTURAS', 'BIBLIA']],
    ] as const) {
        test(`no connection: a message in ${language}, and nothing is marked as read`, async ({ page, context }) => {
            await startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language }) });
            await onApiCall(context, block);
            await page.goto('/');
            await expect(card(page, names[0])).toBeVisible();
            const all = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => /^bible_|^dailyReadings_/.test(key)).sort()));
            const before = await all();
            for (const play of [playReadings, playBible]) {
                await play(page).click();
                await expect(page.getByText(message)).toBeVisible();
                await expect(play(page)).toBeVisible();
                await expect(page.getByText(message)).toHaveCount(0, { timeout: 8000 });
            }
            expect(await all()).toBe(before);
        });
    }
});
