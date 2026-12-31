/** The app starts in the language of the phone, and saved settings are never replaced by the defaults. */
import type { Page } from '@playwright/test';
import { expect, heavyUser, startWithData, stored, test } from './app';

const cards = (page: Page) => page.locator('button.prayer-card');
const TITLE = { en: 'CHOOSE PRAYER', es: 'ELEGIR ORACIÓN' };

test.describe('the app was never opened before', () => {
    test.use({ savedLanguage: null });

    for (const [locale, language, other, inSettings] of [
        ['es-MX', 'es', 'en', ['Ajustes', /^Idioma/]],
        ['en-US', 'en', 'es', ['Settings', /^Language/]],
        ['fr-FR', 'en', 'es', ['Settings', /^Language/]],
    ] as const) {
        test.describe(`a phone in ${locale}`, () => {
            test.use({ locale });

            test('it starts at once in the right language, which can be changed in Settings', async ({ page }) => {
                await page.goto('/#/language');
                await expect(page.getByRole('heading', { name: TITLE[language] })).toBeVisible();
                await expect(cards(page)).toHaveCount(5);
                await expect.poll(() => stored(page, 'rosary_settings')).toMatchObject({ language });

                const [settings, languageRow] = inSettings;
                await page.getByRole('button', { name: settings, exact: true }).click();
                await page.locator('.settings-modal-v2').last().getByRole('button', { name: languageRow }).click();
                await expect(page.getByRole('heading', { name: TITLE[other] })).toBeAttached();

                await page.reload();
                await expect(page.getByRole('heading', { name: TITLE[other] })).toBeVisible();
                expect(await stored(page, 'rosary_settings')).toMatchObject({ language: other });
            });
        });
    }

    test('settings that cannot be read: nothing is written over them', async ({ page, context }) => {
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
    expect(await stored(page, 'rosary_settings')).toEqual({ ...JSON.parse(settings), language: 'en', announcement: 'standard', prayerVoice: 'recorded', voiceNames: {}, readingVoices: {}, keepScreenOn: true, beadVibration: false, meditationSilence: 0, readIntentions: false });
});
