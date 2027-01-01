/** Phase 2.5: the Progress page, and the end of the Rosary. The numbers themselves are in prayerRecord.test.ts. */
import type { Page } from '@playwright/test';
import { TODAY, bibleDay, daysAgo, expect, nextButton, openRosaryHome, progressAt, startPraying, startWithData, stored, test } from './app';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const WEEK = ['glorious', 'joyful', 'sorrowful', 'glorious', 'luminous', 'sorrowful', 'joyful'];
/** Prayed on all days from so many days ago until so many days ago, each with its own mysteries. */
const prayed = (from: number, until: number, without: number[] = []) => JSON.stringify(
    Array.from({ length: from - until + 1 }, (_, index) => from - index).filter((ago) => !without.includes(ago))
        .map((ago) => ({ date: daysAgo(ago), mysteryType: WEEK[new Date(`${daysAgo(ago)}T12:00:00Z`).getUTCDay()] })));
/** The plan of the Bible began 10 days ago: today is day 11. */
const bible = (read: number[]) => ({ bible_start_date: daysAgo(10), bible_completed_days: JSON.stringify(read) });
const row = (page: Page, name: string) => page.getByRole('row', { name: new RegExp(`^${name}`) });

for (const [language, t] of [
    ['en', {
        faithful: '28 of the last 30 days', row: '40 days in a row', total: 'You have prayed 438 Rosaries.', next: 'Today is a good day for the next one.', first: 'Today is a good day for the first one.',
        waiting: '2 days of the Bible are waiting, with no hurry.', read: 'Read day 8', bible: 'Bible', readings: 'Readings', rosary: 'Rosary',
        month: 'December 2026', small: /^March 2026, 31 Rosaries$/, march: 'March 2026', before: 'Previous year', december: 'December 2025', year: 'Your year 2025', loss: /lost|broken|missed|%.*-|vs\./i,
        left: '8 days left in the year', goal: 'Goal: 355 of 365 days · 97%',
    }],
    ['es', {
        faithful: '28 de los últimos 30 días', row: '40 días seguidos', total: 'Has rezado 438 Rosarios.', next: 'Hoy es un buen día para el próximo.', first: 'Hoy es un buen día para el primero.',
        waiting: '2 días de la Biblia te esperan, sin prisa.', read: 'Leer el día 8', bible: 'Biblia', readings: 'Lecturas', rosary: 'Rosario',
        month: 'Diciembre de 2026', small: /^Marzo de 2026, 31 Rosarios$/, march: 'Marzo de 2026', before: 'Año anterior', december: 'Diciembre de 2025', year: 'Tu año 2025', loss: /perdi|rota|fall|vs\./i,
        left: 'Quedan 8 días del año', goal: 'Meta: 355 de 365 días · 97%',
    }],
] as const) {
    test.describe(language, () => {
        test.use({ savedLanguage: language });

        test('Faithful days, days in a row and the year', async ({ page, context }) => {
            await startWithData(context, { rosary_prayer_history: prayed(440, 0, [3, 20, 200]), rosary_start_date: '2026-01-01' });
            await page.goto('/#/progress');
            const card = page.locator('.faithful-days');
            await expect(card.locator('.faithful-days-count')).toHaveText(t.faithful);
            await expect(card.locator('.day-bead')).toHaveCount(30);
            await expect(card.locator('.day-bead.is-prayed')).toHaveCount(28);
            await expect(card).toContainText(t.total);
            await expect(card).not.toContainText(t.next);
            await expect(page.locator('.year-card')).toContainText(t.left);
            await expect(page.locator('.progress-cards')).not.toContainText(t.loss);
        });

        test('after missed days there is no reproach, and without a history too', async ({ page, context }) => {
            await startWithData(context, { rosary_prayer_history: prayed(40, 4) });
            await page.goto('/#/progress');
            await expect(page.locator('.faithful-days')).toContainText(t.next);
            await expect(page.locator('.progress-cards')).not.toContainText(t.loss);
            await page.evaluate(() => localStorage.removeItem('rosary_prayer_history'));
            await page.reload();
            await expect(page.locator('.faithful-days')).toContainText(t.first);
            await expect(page.locator('.day-bead.is-prayed')).toHaveCount(0);
        });

        test('the Bible that waits opens from here, and its ring fills when it is read later', async ({ page, context }) => {
            await startWithData(context, {
                rosary_prayer_history: prayed(40, 0), dailyReadings_history: JSON.stringify([daysAgo(1), TODAY]), ...bible([1, 2, 3, 4, 5, 6, 7, 9]),
            });
            await page.goto('/#/progress');
            await expect(page.locator('.last-seven-waiting p')).toHaveText(t.waiting);
            await expect(row(page, t.rosary).locator('.is-done')).toHaveCount(7);
            await expect(row(page, t.bible).locator('.is-done')).toHaveCount(4);
            await expect(row(page, t.readings).locator('.is-done')).toHaveCount(2);
            await button(page, t.read).click();
            await expect(bibleDay(page)).toContainText('8');
            await page.evaluate(() => localStorage.setItem('bible_completed_days', '[1,2,3,4,5,6,7,8,9,10]'));
            await page.goBack();
            await expect(row(page, t.bible).locator('.is-done')).toHaveCount(6);
            await expect(page.locator('.last-seven-waiting')).toHaveCount(0);
        });

        test('a small month opens above, and the year before too', async ({ page, context }) => {
            await startWithData(context, { rosary_prayer_history: prayed(440, 0), rosary_start_date: '2026-01-01' });
            await page.goto('/#/progress');
            const month = page.locator('.month-card h2');
            await expect(month).toHaveText(t.month);
            await page.getByRole('button', { name: t.small }).click();
            await expect(month).toHaveText(t.march);
            await expect(month).toBeInViewport();
            await expect(page.locator('.month-day.is-prayed')).toHaveCount(31);
            await button(page, t.before).click();
            await expect(month).toHaveText(t.december);
            await expect(page.locator('.year-card h2')).toHaveText(t.year);
            await expect(button(page, t.before)).toBeDisabled();
        });
    });
}

test('a small screen and the largest text: nothing is wider than the screen', async ({ page, context }) => {
    await page.setViewportSize({ width: 344, height: 700 });
    for (const language of ['en', 'es']) {
        await startWithData(context, { rosary_prayer_history: prayed(440, 0), ...bible([1]), rosary_settings: JSON.stringify({ language, fontSize: 'xl' }) });
        await page.goto('/#/progress');
        await expect(page.locator('.year-card')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(344);
        await page.evaluate(() => localStorage.clear());
    }
});

// ─── The end of the Rosary ─────────────────────────────────────────────────

const finish = async (page: Page) => {
    await startPraying(page);
    await nextButton(page).click();
    await expect(page.locator('.completion-title')).toBeVisible();
};
const INTENTIONS = JSON.stringify([1, 2, 3, 4, 5].map((n) => ({ id: `${n}`, text: `Invented intention ${n}`, addedOn: TODAY, state: n === 2 ? 'answered' : 'active', changedAt: n })));

test('the end: five mysteries, the numbers with the Rosary of now, and the intentions', async ({ page, context }) => {
    await startWithData(context, { ...progressAt(90), rosary_prayer_history: prayed(40, 1), rosary_intentions_v1: INTENTIONS });
    await finish(page);
    await expect(page.locator('.rosary-complete-mysteries img')).toHaveCount(5);
    await expect(page.getByRole('img', { name: 'The Resurrection' })).toBeVisible();
    await expect(page.locator('.rosary-complete-numbers dd')).toHaveText(['41', '30']);
    await expect(page.locator('.rosary-complete-intentions li')).toHaveText(['Invented intention 1', 'Invented intention 3', 'Invented intention 4']);
    await expect(page.locator('.rosary-complete-intentions')).toContainText('and 1 more');
});

const ALL_BIBLE = bible([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const READINGS = { dailyReadings_history: JSON.stringify([TODAY]) };
const SACRED = { sacred_prayer_history: JSON.stringify([{ date: TODAY }]) };
for (const [what, data, name, address] of [
    ['a day of the Bible that waits', bible([1, 2, 3]), 'Read the Bible · Day 4', 'bible-in-year'],
    ['the Daily Readings, when the Bible is read', ALL_BIBLE, 'Daily Readings of today', 'daily-readings'],
    ['the Daily Readings, when the Bible was never begun', {}, 'Daily Readings of today', 'daily-readings'],
    ['Sacred Prayers, when both are read', { ...ALL_BIBLE, ...READINGS }, 'Pray Sacred Prayers', 'sacred-prayers'],
] as const) {
    test(`the end offers ${what}, and Back leads to the first screen`, async ({ page, context }) => {
        await startWithData(context, { ...progressAt(90), ...data });
        await finish(page);
        await expect(page.locator('.rosary-complete-buttons button')).toHaveText([name, 'See my journey', 'Return Home']);
        await button(page, name).click();
        await expect(page).toHaveURL(new RegExp(`#/${address}$`));
        await page.goBack();
        await expect(page).toHaveURL(/#\/prayer-selection$/);
        expect(await stored(page, 'rosary_prayer_history')).toHaveLength(1);
    });
}

test('when nothing is open, the end offers the journey and Home', async ({ page, context }) => {
    await startWithData(context, { ...progressAt(90), ...ALL_BIBLE, ...READINGS, ...SACRED });
    await finish(page);
    await expect(page.locator('.rosary-complete-buttons button')).toHaveText(['See my journey', 'Return Home']);
    await button(page, 'See my journey').click();
    await expect(page.locator('.faithful-days')).toContainText('1 of the last 30 days');
    await page.goBack();
    await expect(page.locator('.mystery-card-title')).toBeVisible();
});

test('the end can be left at once, without waiting for the pictures', async ({ page, context }) => {
    await startWithData(context, progressAt(90));
    await page.route('**/images/**', () => undefined);
    await startPraying(page);
    await nextButton(page).click();
    await button(page, 'Return Home').click({ timeout: 1500 });
    await expect(page.locator('.mystery-card-title')).toBeVisible();
});

test('with reduced motion everything is there at once', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await startWithData(context, { ...progressAt(91) });
    await openRosaryHome(page);
    await button(page, 'Pray').click();
    await expect(page.locator('.rosary-complete-blessing')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
