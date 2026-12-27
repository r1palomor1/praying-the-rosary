/** The items of the Rosary gate that need a voice, in both languages, with the voices of the phone. They are simulated. With recordings: recorded.spec.ts */
import type { Page } from '@playwright/test';
import { expect, openSettingsWhilePraying, progressAt, startWithData, stored, takeOverSpeech, test } from './app';

const PROGRESS = 'rosary_prayer_progress_glorious';
const STEPS = 92;
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const step = async (page: Page) => (await stored(page, PROGRESS))?.currentStepIndex ?? 0;

const WORDS = {
    en: { play: 'Play', stop: 'Stop', next: 'Next', previous: 'Previous', pray: 'Pray', hail: /^Hail Mary/, holy: /^Holy Mary/, learnMore: 'Learn More', lang: 'en-US' },
    es: { play: 'Reproducir', stop: 'Detener', next: 'Siguiente', previous: 'Anterior', pray: 'Rezar', hail: /^Dios te salve/, holy: /^Santa María/, learnMore: 'Profundizar', lang: 'es-ES' },
};

for (const language of ['en', 'es'] as const) {
    const t = WORDS[language];
    const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
    const settings = { rosary_settings: JSON.stringify({ language, prayerVoice: 'phone' }) };
    const pray = async (page: Page) => {
        await page.goto('/#/home');
        await button(page, t.pray).click();
        await expect(audioButton(page)).toHaveAccessibleName(t.play);
    };

    test.describe(language, () => {
        test('R6: continuous audio from the first prayer to the end, without a stall', async ({ page, context }) => {
            await startWithData(context, settings);
            await page.addInitScript((key) => {
                const steps: number[] = [];
                Object.assign(window, { steps });
                const setItem = Storage.prototype.setItem;
                Storage.prototype.setItem = function (name: string, value: string) {
                    if (name === key) steps.push(JSON.parse(value).currentStepIndex);
                    setItem.call(this, name, value);
                };
            }, PROGRESS);
            await pray(page);
            await audioButton(page).click();
            await expect(async () => {
                await page.clock.runFor(3_000);
                await expect(page.locator('.completion-title')).toBeVisible({ timeout: 10 });
            }).toPass({ intervals: [0], timeout: 50_000 });
            const steps = await page.evaluate(() => (window as unknown as { steps: number[] }).steps);
            expect([...new Set(steps)]).toEqual(Array.from({ length: STEPS - 1 }, (_, index) => index + 1));
            expect(await stored(page, 'rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
        });

        test('R9: stop, play, Next and Previous: never two voices, and no prayer is skipped', async ({ page, context }) => {
            await startWithData(context, { ...settings, ...progressAt(12) });
            await pray(page);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await voice.finish();
            expect(await voice.now()).toMatch(t.holy);
            await audioButton(page).click(); // Stop
            await voice.finish();
            expect(await voice.now()).toBeNull();
            await audioButton(page).click(); // It goes on with the second half
            expect(await voice.now()).toMatch(t.holy);
            await voice.finish();
            expect(await step(page)).toBe(13);
            expect(await voice.now()).toMatch(t.hail);

            await button(page, t.next).click();
            expect(await step(page)).toBe(14);
            expect(await voice.now()).toBeNull();
            await audioButton(page).click();
            await button(page, t.previous).click();
            await button(page, t.previous).click();
            expect(await step(page)).toBe(12);
            await page.waitForTimeout(700);
            expect(await voice.now()).toBeNull();
            // Next in the short silence between two prayers
            await audioButton(page).click();
            await voice.finish();
            await page.evaluate(() => {
                const { heard } = window as unknown as { heard: { now: SpeechSynthesisUtterance | null } };
                const last = heard.now;
                heard.now = null;
                last?.onend?.(new Event('end') as SpeechSynthesisEvent);
            });
            await button(page, t.next).click();
            await page.waitForTimeout(700);
            expect(await step(page)).toBe(14);
            expect(await voice.now()).toBeNull();
            // Fast taps on Play and Stop
            for (let tap = 0; tap < 5; tap++) await audioButton(page).click();
            expect(await voice.now()).toMatch(t.hail);
            expect(await voice.atOnce(), 'two voices at the same time').toBe(0);
        });

        test('R12: Learn More opens and closes, and the voice goes on', async ({ page, context }) => {
            await startWithData(context, { ...settings, ...progressAt(12) });
            await pray(page);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await button(page, t.learnMore).click();
            await expect(page.locator('.learn-more')).toBeVisible();
            await voice.finish();
            await voice.finish();
            expect(await step(page)).toBe(13);
            await page.locator('.learn-more .ui-screen-header-buttons button').last().click();
            await expect(page.locator('.learn-more')).toHaveCount(0);
            await expect(audioButton(page)).toHaveAccessibleName(t.stop);
            expect(await voice.now()).toMatch(t.hail);
            expect(await voice.atOnce()).toBe(0);
        });

        test('R13: another speed and text size take effect at once, and are kept', async ({ page, context }) => {
            await startWithData(context, { ...settings, ...progressAt(12) });
            await pray(page);
            let voice = await takeOverSpeech(page);
            await audioButton(page).click();
            const before = await voice.manner();
            expect(before).toMatchObject({ lang: t.lang });
            const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
            const sizeBefore = await size();
            await openSettingsWhilePraying(page);
            const window = page.locator('.settings-modal-v2').last();
            await window.locator('.settings-speed-slider').fill('1.2');
            await window.getByRole('button', { name: /Text Size|Tamaño de Texto/ }).click();
            await page.locator('.settings-picker-option').last().click();
            await voice.finish();
            const after = await voice.manner();
            expect(before!.rate).toBeCloseTo(0.85);
            expect(after!.rate).toBeCloseTo(1.2);
            await expect.poll(size).toBeGreaterThan(sizeBefore);
            const sizeAfter = await size();

            await page.reload();
            await expect(audioButton(page)).toHaveAccessibleName(t.play);
            voice = await takeOverSpeech(page);
            await audioButton(page).click();
            expect(await voice.manner()).toEqual(after);
            expect(await size()).toBe(sizeAfter);
        });
    });
}
