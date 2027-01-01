/** T2.1.2: a forgotten Rosary can be added in the calendar, and a wrong one removed. */
import type { Page } from '@playwright/test';
import { expect, startWithData, stored, test, TODAY } from './app';

const HISTORY = 'rosary_prayer_history';
const DAYS = [
    { date: '2026-12-20', mysteryType: 'glorious' },
    { date: '2026-12-22', mysteryType: 'sorrowful' },
    { date: TODAY, mysteryType: 'glorious' },
];
const day = (page: Page, name: string) => page.locator('button.month-day').and(page.getByRole('button', { name, exact: true }));
const monthlyTotal = (page: Page) => page.locator('.month-card .goal-line-total strong');

for (const [language, t] of [
    ['en', { missed: '21 December, no Rosary', added: '21 December, Joyful Mysteries', chosen: /Joyful Mysteries.*Traditional/, add: 'Add a Rosary', remove: 'Remove Joyful Mysteries', confirm: 'Remove', undo: 'Undo', total: (count: number) => `${count} Rosaries` }],
    ['es', { missed: '21 Diciembre, sin Rosario', added: '21 Diciembre, Misterios Gozosos', chosen: /Misterios Gozosos.*tradicionales/, add: 'Añadir un Rosario', remove: 'Quitar Misterios Gozosos', confirm: 'Quitar', undo: 'Deshacer', total: (count: number) => `${count} Rosarios` }],
] as const) {
    test.describe(language, () => {
        test.use({ savedLanguage: language });

        test('add, remove and undo: the numbers and the calendar follow at once', async ({ page, context }) => {
            await startWithData(context, { [HISTORY]: JSON.stringify(DAYS), rosary_last_completed: TODAY });
            await page.goto('/#/progress');
            await expect(monthlyTotal(page)).toHaveText(t.total(3));

            await day(page, t.missed).click();
            const sheet = page.getByRole('dialog');
            await expect(sheet.getByRole('radio', { name: t.chosen })).toBeChecked();
            await sheet.getByRole('button', { name: t.add }).click();
            await expect(sheet).toHaveCount(0);
            await expect(monthlyTotal(page)).toHaveText(t.total(4));
            await expect(day(page, t.added)).toBeFocused();
            const added = [DAYS[0], { date: '2026-12-21', mysteryType: 'joyful', source: 'manual' }, DAYS[1], DAYS[2]];
            expect(await stored(page, HISTORY)).toEqual(added);

            await day(page, t.added).click();
            await sheet.getByRole('button', { name: t.remove }).click();
            await page.locator('.confirm-modal').getByRole('button', { name: t.confirm, exact: true }).click();
            await expect(day(page, t.missed)).toBeVisible();
            await expect(monthlyTotal(page)).toHaveText(t.total(3));
            expect(await stored(page, HISTORY)).toEqual(DAYS);

            await page.getByRole('button', { name: t.undo }).click();
            await expect(day(page, t.added)).toBeVisible();
            expect(await stored(page, HISTORY)).toEqual(added);
        });
    });
}

test('Back and Escape close the sheet, not the screen; future days cannot be chosen', async ({ page }) => {
    await page.goto('/#/progress');
    await expect(day(page, '24 December, no Rosary')).toBeDisabled();
    for (const close of [() => page.goBack(), () => page.keyboard.press('Escape')]) {
        await day(page, '1 December, no Rosary').click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await close();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(day(page, '1 December, no Rosary')).toBeVisible();
    }
    expect(await stored(page, HISTORY)).toBeNull();
});
