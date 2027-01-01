/** Phase 4.4, T4.4.6: a finished day of Daily Readings is remembered, however it was finished. */
import type { BrowserContext, Page } from '@playwright/test';
import { TODAY, expect, heavyUser, listenToReadings, readingParts, readingsReader, startWithData, stored, takeOverSpeech, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page, name: string) => page.locator('button.prayer-card', { hasText: name });
const history = (page: Page) => stored(page, 'dailyReadings_history');
const HISTORY = ['2026-12-17', '2026-12-20'];
const SAVED = `dailyReadings_completed_${TODAY}`;

/** Two readings and the words of the Pope. Any of them can be missing. */
async function start(context: BrowserContext, { language = 'en', hasReadings = true, hasReflection = true } = {}) {
    await startWithData(context, {
        ...Object.fromEntries(Object.entries(heavyUser).filter(([key]) => !key.startsWith('dailyReadings_c'))),
        rosary_settings: JSON.stringify({ language }), dailyReadings_history: JSON.stringify(HISTORY),
        'dailyReadings_chunk_progress_2026-11-22_usccb-0': '1', 'dailyReadings_chunk_progress_2026-11-23_usccb-0': '1',
    });
    await context.route(/\/api\/readings/, (route) => (hasReadings
        ? route.fulfill({ json: { title: 'Test day', readings: [1, 2].map((n) => ({ title: 'Reading', citation: `Test ${n}:1`, text: `Invented reading ${n}.` })) }, headers: CORS })
        : route.fulfill({ status: 500, json: { error: 'x' }, headers: CORS })));
    await context.route(/\/api\/vatican-reflection/, (route) => (hasReflection
        ? route.fulfill({ json: { reflection: { title: 'Words of the Pope', content: 'Invented words.', date: TODAY } }, headers: CORS })
        : route.fulfill({ status: 500, json: { error: 'x' }, headers: CORS })));
}
const openReadings = async (page: Page, sections = 3) => {
    await page.goto('/#/daily-readings');
    await expect(readingParts(page)).toHaveCount(sections);
};
const isRemembered = async (page: Page) => {
    await expect.poll(() => history(page), { timeout: 15_000 }).toEqual([...HISTORY, TODAY]);
    expect([...await stored(page, SAVED) as string[]].sort()).toEqual(['reflection', 'usccb-0', 'usccb-1']);
};

test('Play All, also when the screen is left', async ({ page, context }) => {
    await start(context);
    await openReadings(page);
    const voice = await takeOverSpeech(page);
    await listenToReadings(page).click();
    await voice.finishUntil(/Invented reading 2/);
    expect(await stored(page, SAVED)).toEqual(['usccb-0']);
    await button(page, 'Back').click();
    await expect(card(page, 'READINGS')).toBeVisible();
    await voice.finishUntil(/Invented words/);
    expect(await stored(page, SAVED)).toEqual(['usccb-0', 'usccb-1']);
    expect(await history(page)).toEqual(HISTORY);
    await voice.finish();
    await isRemembered(page);
    await expect(card(page, 'READINGS').locator('.lucide-check')).toBeVisible();
});

test('the quick play on Home', async ({ page, context }) => {
    await start(context);
    await page.goto('/');
    await button(page, 'Play All Daily Readings').click();
    await isRemembered(page);
});

test('one after the other: played, and marked by hand', async ({ page, context }) => {
    await start(context);
    await openReadings(page);
    const listen = (part: number) => readingParts(page).nth(part).getByRole('button', { name: /^Listen: / }).click();
    await listen(2);
    await expect.poll(() => stored(page, SAVED)).toEqual(['reflection']);
    await button(page, 'Read: Reading, Test 1:1').click();
    await readingsReader(page).getByRole('button', { name: 'Read, on to Reading' }).click();
    await expect(readingsReader(page).getByText('Invented reading 2.')).toBeVisible();
    await readingsReader(page).getByRole('button', { name: 'Close', exact: true }).click();
    expect(await history(page)).toEqual(HISTORY);
    await listen(1);
    await isRemembered(page);
    await expect(page.getByText('Completed', { exact: true })).toBeVisible();
    await expect(button(page, 'Mark as Complete')).toHaveCount(0);
});

test('Mark as Complete', async ({ page, context }) => {
    await start(context);
    await openReadings(page);
    await button(page, 'Mark as Complete').click();
    await isRemembered(page);
});

test('only the words of the Pope loaded: they can be read, and the day does not count', async ({ page, context }) => {
    await start(context, { hasReadings: false });
    await openReadings(page, 1);
    await expect(page.getByText(/could not be loaded/)).toHaveCount(1);
    await readingParts(page).getByRole('button', { name: /^Listen: / }).click();
    await expect.poll(() => stored(page, SAVED)).toEqual(['reflection']);
    expect(await history(page)).toEqual(HISTORY);
});

test('only the words of the Pope are missing: the day counts', async ({ page, context }) => {
    await start(context, { hasReflection: false });
    await openReadings(page, 2);
    await expect(page.getByText('The words of the Popes could not be loaded.')).toBeVisible();
    await listenToReadings(page).click();
    await expect.poll(() => history(page), { timeout: 15_000 }).toEqual([...HISTORY, TODAY]);
});

test('a reading that goes on is not marked on the day that is shown meanwhile', async ({ page, context }) => {
    await start(context);
    await page.goto('/');
    const voice = await takeOverSpeech(page);
    await button(page, 'Play All Daily Readings').click();
    await voice.finishUntil(/Invented reading 1/);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('dailyReading:readingComplete', { detail: { date: '2026-12-01', completed: ['usccb-0', 'usccb-1', 'reflection'] } })));
    await expect(card(page, 'READINGS').locator('.lucide-check')).toHaveCount(0);
    await voice.finishUntil(/Invented words/);
    await voice.finish();
    await expect(card(page, 'READINGS').locator('.lucide-check')).toBeVisible();
});

for (const [language, words] of [['en', { again: 'Previous month', day: '23 December, no Rosary, Daily Readings read', other: '22 December', legend: 'Daily Readings read' }],
    ['es', { again: 'Mes anterior', day: '23 Diciembre, sin Rosario, Lecturas Diarias leídas', other: '22 Diciembre', legend: 'Lecturas Diarias leídas' }]] as const) {
    test(`60 days later it is still there, with a book on the calendar, ${language}`, async ({ page, context }) => {
        await start(context, { language });
        await openReadings(page);
        await button(page, language === 'es' ? 'Marcar como Completado' : 'Mark as Complete').click();
        await isRemembered(page);
        expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('_chunk_progress_2026-11')))).toEqual(['dailyReadings_chunk_progress_2026-11-23_usccb-0']);

        await page.clock.setFixedTime(new Date('2027-02-21T18:00:00Z'));
        await page.goto('/#/daily-readings');
        await page.reload();
        await expect(page.locator('.date-strip-date')).toContainText('21');
        await isRemembered(page);
        await page.goto('/#/progress');
        const books = page.locator('.calendar-day-v2 .calendar-book');
        await expect(page.locator('.calendar-day-v2:not(.empty)')).toHaveCount(28);
        await expect(books).toHaveCount(0);
        await expect(page.getByText(words.legend, { exact: true })).toHaveCount(0);
        await button(page, words.again).click();
        await button(page, words.again).click();
        await expect(books).toHaveCount(3);
        await expect(page.getByText(words.legend, { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: words.day })).toBeVisible();
        await expect(page.getByRole('button', { name: new RegExp(`^${words.other}`) })).not.toHaveAccessibleName(new RegExp(words.legend));
    });
}
