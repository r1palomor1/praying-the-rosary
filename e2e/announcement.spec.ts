/** The announcement of a mystery: what is shown is what is said, in the length the person chose. */
import type { Page } from '@playwright/test';
import { expect, progressAt, settingsWindow, startWithData, stored, takeOverSpeech, test } from './app';

const STEP = 6; // The first mystery
const WORDS = {
    en: { pray: 'Pray', settings: 'Settings', announcement: /^Mystery Announcement/, short: /^Short/, full: /^Full/, reflection: /^reflection$/i, reference: 'Matthew 28:5-6', said: 'Matthew, chapter 28.', fruit: 'Fruit of the mystery: Faith' },
    es: { pray: 'Rezar', settings: 'Configuración', announcement: /^Anuncio del Misterio/, short: /^Corto/, full: /^Completo/, reflection: /^reflexión$/i, reference: 'Mateo 28:5-6', said: 'Mateo, capítulo 28.', fruit: 'Fruto del misterio: Fe' },
};

for (const language of ['en', 'es'] as const) {
    for (const mysteryLayout of ['cinematic', 'classic'] as const) {
        test(`${language}, ${mysteryLayout}: Standard, Full and Short`, async ({ page, context }) => {
            const t = WORDS[language];
            await startWithData(context, { ...progressAt(STEP), rosary_settings: JSON.stringify({ language, mysteryLayout }) });
            await page.goto('/#/home');
            await page.getByRole('button', { name: t.pray, exact: true }).click();
            const screen = page.locator('.mystery-screen-container');
            const headings = screen.locator('h3');
            const texts = screen.locator('.cinematic-text, .classic-text');
            await expect(headings.first()).toHaveText(new RegExp(`^${t.reference}$`, 'i'));
            await expect(texts).toHaveCount(1);
            const scripture = (await texts.first().textContent())!.trim();
            const voice = await takeOverSpeech(page);
            const sayAll = async (count: number) => {
                await page.locator('.nav-btn-audio').click();
                for (let phrase = 1; phrase < count; phrase++) await voice.finish();
                const said = (await voice.said()).slice(-count);
                await page.locator('.nav-btn-audio').click();
                await page.getByRole('button', { name: language === 'en' ? 'Previous' : 'Anterior', exact: true }).click();
                await page.getByRole('button', { name: language === 'en' ? 'Next' : 'Siguiente', exact: true }).click();
                return said;
            };
            const choose = async (length: RegExp) => {
                await page.getByRole('button', { name: t.settings, exact: true }).last().click();
                await settingsWindow(page).getByRole('button', { name: t.announcement }).click();
                await page.locator('.settings-picker-option', { hasText: length }).click();
                await expect(page.locator('.settings-picker-modal')).toHaveCount(0);
                await settingsWindow(page).getByRole('button', { name: language === 'en' ? 'CLOSE' : 'CERRAR' }).click();
            };
            const spoken = (text: string) => text.replace(/[¡¿"“”]/g, '');

            const standard = await sayAll(4);
            expect(standard.slice(1)).toEqual([t.said, spoken(scripture), t.fruit]);

            await choose(t.full);
            await expect(texts).toHaveCount(2);
            await expect(headings.filter({ hasText: t.reflection })).toBeVisible();
            const meditation = (await texts.nth(1).textContent())!.trim();
            const full = await sayAll(6);
            expect(full.slice(1).map((text) => text.toLowerCase())).toEqual(
                [t.said, spoken(scripture), language === 'en' ? 'Reflection' : 'Reflexión', spoken(meditation), t.fruit].map((text) => text.toLowerCase()));

            await choose(t.short);
            await expect(texts).toHaveCount(0);
            const short = await sayAll(2);
            expect(short).toEqual([standard[0], t.fruit]);

            // It stays after the app is opened again, and is stored beside the other settings
            await page.reload();
            await expect(screen.or(page.locator('.home-container')).first()).toBeVisible();
            expect(await stored(page, 'rosary_settings')).toMatchObject({ language, mysteryLayout, announcement: 'short' });
        });
    }
}

test('Back closes the choice of the announcement, not the settings', async ({ page, context }) => {
    await startWithData(context, {});
    const open = async (where: Page) => {
        await where.goto('/');
        await where.getByRole('button', { name: 'Settings', exact: true }).click();
        await settingsWindow(where).getByRole('button', { name: /^Mystery Announcement/ }).click();
    };
    await open(page);
    await expect(page.locator('.settings-picker-modal')).toBeVisible();
    await page.goBack();
    await expect(page.locator('.settings-picker-modal')).toHaveCount(0);
    await expect(settingsWindow(page)).toBeVisible();
});
