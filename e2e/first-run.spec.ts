/** Phase 1.4: the language is asked once, and saved settings are never replaced by the defaults. */
import type { Page } from '@playwright/test';
import { expect, heavyUser, startWithData, stored, test } from './app';

const cards = (page: Page) => page.locator('button.prayer-card');
const english = (page: Page) => page.getByRole('button', { name: 'English' });
const spanish = (page: Page) => page.getByRole('button', { name: 'Español' });

test.describe('the app was never opened before', () => {
    test.use({ savedLanguage: null });

    for (const [locale, suggested, other, title] of [
        ['es-MX', spanish, english, 'ELEGIR ORACIÓN'],
        ['en-US', english, spanish, 'CHOOSE PRAYER'],
        ['fr-FR', english, spanish, 'CHOOSE PRAYER'],
    ] as const) {
        test.describe(`a phone in ${locale}`, () => {
            test.use({ locale });

            test('its language is marked, saved when chosen, and never asked again', async ({ page }) => {
                await page.goto('/');
                await expect(suggested(page)).toBeFocused();
                await expect(suggested(page)).toHaveClass(/language-option-suggested/);
                await expect(other(page)).not.toHaveClass(/language-option-suggested/);
                expect(await stored(page, 'rosary_settings'), 'nothing is saved before the choice').toBeNull();

                // Reloading without choosing asks again.
                await page.reload();
                await expect(suggested(page)).toBeFocused();

                await page.keyboard.press('Enter');
                await expect(page.getByRole('heading', { name: title })).toBeFocused();
                expect(await stored(page, 'rosary_settings')).toMatchObject({ language: suggested === spanish ? 'es' : 'en' });

                await page.reload();
                await expect(page.getByRole('heading', { name: title })).toBeVisible();
                await expect(english(page)).toHaveCount(0);
            });

            test('the other language can be chosen, and Back does not return to the question', async ({ page }) => {
                await page.goto('/#/progress');
                await other(page).click();
                await expect(cards(page)).toHaveCount(5);
                expect(await stored(page, 'rosary_settings')).toMatchObject({ language: other === spanish ? 'es' : 'en' });
                await page.locator('button.prayer-card', { hasText: /ROSARY|ROSARIO/ }).click();
                await expect(page.locator('.mystery-card-title')).toBeVisible();
                await page.goBack();
                await expect(cards(page)).toHaveCount(5);
            });
        });
    }

    test('settings that cannot be read: not asked, and nothing is written over them', async ({ page, context }) => {
        await startWithData(context, { rosary_settings: '{"language":"es","volume":0.' });
        await page.goto('/');
        await expect(cards(page)).toHaveCount(5);
        expect(await page.evaluate(() => localStorage.getItem('rosary_settings'))).toBe('{"language":"es","volume":0.');
    });
});

test('Spanish, speed, text size and what this version does not know survive reloading', async ({ page, context }) => {
    const settings = JSON.stringify({
        theme: 'dark', language: 'es', volume: 0.35, speechRate: 1.15, fontSize: 'xl', audioEnabled: false, mysteryLayout: 'classic', fromTheFuture: { kept: true },
    });
    await startWithData(context, { ...heavyUser, rosary_settings: settings });
    await page.goto('/');
    for (let round = 0; round < 3; round++) {
        await expect(page.getByRole('heading', { name: 'ELEGIR ORACIÓN' })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-font-size', 'xl');
        expect(await page.evaluate(() => localStorage.getItem('rosary_settings'))).toBe(settings);
        await page.reload();
    }

    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.locator('.settings-modal-v2').last().getByRole('button', { name: /^Idioma/ }).click();
    await expect(page.getByRole('heading', { name: 'CHOOSE PRAYER' })).toBeAttached();
    expect(await stored(page, 'rosary_settings')).toEqual({ ...JSON.parse(settings), language: 'en' });
});
