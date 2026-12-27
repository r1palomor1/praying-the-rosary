/** Phase 2.1: one player for the prayer screen and quick play, and only one voice at a time. */
import type { Page } from '@playwright/test';
import { beadCount, expect, openRosaryHome, openSettingsWhilePraying, progressAt, rosaryCard, startPraying, startWithData, stepOnScreen, stored, takeOverSpeech, test } from './app';

const PROGRESS = 'rosary_prayer_progress_glorious';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The large round button of the prayer screen. */
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const step = async (page: Page) => (await stored(page, PROGRESS))?.currentStepIndex ?? 0;
const at = (address: string) => new RegExp(`#/${address}$`);

test.describe('the voice goes on', () => {
    test('on the Rosary home and the first screen, and the prayer shows the same step without a break', async ({ page, context }) => {
        await startWithData(context, progressAt(12));
        await startPraying(page);
        const voice = await takeOverSpeech(page);
        await audioButton(page).click();
        await expect(audioButton(page)).toHaveAccessibleName('Stop');
        expect(await voice.now()).toMatch(/^Hail Mary/);
        const cancels = await voice.cancels();

        await page.goBack();
        await expect(page).toHaveURL(at('home'));
        await voice.finish();
        expect(await voice.now()).toMatch(/^Holy Mary/);
        await voice.finish();
        expect(await step(page)).toBe(13);

        await page.goBack();
        await expect(button(page, 'Stop Rosary')).toBeVisible();
        await expect(rosaryCard(page)).toContainText('Hail Mary • 6 of 10');
        await voice.finish();
        await voice.finish();
        await expect(rosaryCard(page)).toContainText('Hail Mary • 7 of 10');
        expect(await step(page)).toBe(14);

        const said = (await voice.said()).length;
        const between = await voice.cancels();
        await rosaryCard(page).click();
        await expect(page).toHaveURL(at('prayer'));
        await expect(audioButton(page)).toHaveAccessibleName('Stop');
        await expect(beadCount(page)).toHaveText('Hail Mary 7 of 10');
        expect((await voice.said()).length, 'nothing is said again').toBe(said);
        expect(await voice.cancels(), 'nothing is interrupted').toBe(between);
        expect(cancels).toBeGreaterThan(0);
        await voice.finish();
        expect(await voice.now()).toMatch(/^Holy Mary/);

        // Stopped on the Rosary home, it stays at its place.
        await page.goBack();
        await expect(page).toHaveURL(at('prayer-selection'));
        await button(page, 'Stop Rosary').click();
        await voice.finish();
        expect(await voice.now()).toBeNull();
        expect(await step(page)).toBe(14);
    });

    // Mysteries, Prayers and Progress have a small player bar: see mini-player.spec.ts
    test('outside the Rosary it waits, and goes on with the interrupted words', async ({ page, context }) => {
        await startWithData(context, progressAt(12));
        await startPraying(page);
        const voice = await takeOverSpeech(page);
        await audioButton(page).click();
        await voice.finish();
        await page.goBack();
        await page.goBack();
        for (const name of ['SACRED', 'READINGS', 'BIBLE', 'INSPIRATION']) {
            await expect(page).toHaveURL(at('prayer-selection'));
            if (!(await voice.now())) await button(page, 'Play Rosary').click();
            expect(await voice.now()).toMatch(/^Holy Mary/);
            await page.locator('button.prayer-card', { hasText: name }).click();
            await expect.poll(() => voice.now()).toBeNull();
            await page.waitForTimeout(700);
            expect(await voice.now()).toBeNull();
            await expect(page.locator('.mini-player')).toHaveCount(0);
            expect(await step(page)).toBe(12);
            await page.goBack();
        }
    });

    test('Next stops the voice and shows the next prayer; the phone locked stops it too', async ({ page, context }) => {
        await startWithData(context, progressAt(12));
        await startPraying(page);
        const voice = await takeOverSpeech(page);
        await audioButton(page).click();
        await button(page, 'Next').click();
        await expect(audioButton(page)).toHaveAccessibleName('Play');
        expect(await voice.now()).toBeNull();
        expect(await step(page)).toBe(13);
        await audioButton(page).click();
        expect(await voice.now()).toMatch(/^Hail Mary/);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(audioButton(page)).toHaveAccessibleName('Play');
        expect(await step(page)).toBe(13);
    });
});

test.describe('the introduction', () => {
    test('left during the introduction, no prayer opens by itself', async ({ page }) => {
        await openRosaryHome(page);
        const voice = await takeOverSpeech(page);
        await page.locator('.play-all-btn-large').click();
        expect(await voice.now()).toMatch(/^The Glorious Mysteries/);
        await page.goBack();
        await expect(page).toHaveURL(at('prayer-selection'));
        await voice.finish();
        await expect(page).toHaveURL(at('prayer-selection'));
        await expect(button(page, 'Stop Rosary')).toBeVisible();

        await button(page, 'Stop Rosary').click();
        await rosaryCard(page).click();
        await page.locator('.play-all-btn-large').click();
        expect(await voice.now()).toMatch(/^The Glorious Mysteries/);
        await button(page, 'Progress').click();
        await voice.finish();
        await expect(page).toHaveURL(at('progress'));
    });

    test('it is followed by the prayer when Home stays open; Pray does not wait for its end', async ({ page }) => {
        await openRosaryHome(page);
        const voice = await takeOverSpeech(page);
        await page.locator('.play-all-btn-large').click();
        await voice.finishUntil(/^By the sign/);
        await expect(page).toHaveURL(at('prayer'));
        await expect(audioButton(page)).toHaveAccessibleName('Stop');
        const first = (await voice.said()).at(-1)!;
        expect(await stepOnScreen(page).then(({ text }) => text)).toContain(first.slice(0, 30));
        expect((await voice.said()).filter((text) => text === first)).toHaveLength(1);

        await page.goBack();
        await page.locator('.play-all-btn-large').click();
        await page.locator('.play-all-btn-large').click();
        expect(await voice.now()).toMatch(/^The Glorious Mysteries/);
        await button(page, 'Pray').click();
        await expect(page).toHaveURL(at('prayer'));
        await expect.poll(() => voice.now()).toBe(first);
    });
});

test('R12: an answer in the AI chat makes the Rosary wait, also after the chat is closed', async ({ page, context }) => {
    await startWithData(context, progressAt(12));
    await startPraying(page);
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await voice.finish();
    await button(page, 'Learn More').click();
    expect(await voice.now(), 'reading about the mystery does not stop the prayer').toMatch(/^Holy Mary/);
    await page.getByRole('button', { name: 'AI Chat' }).click();
    await button(page, 'Play audio').first().click();
    await expect.poll(() => voice.now()).toMatch(/^I have read the section/);
    while (await button(page, 'Stop audio').count()) await voice.finish();
    expect(await voice.now(), 'the Rosary does not go on by itself').toBeNull();

    await button(page, 'Play audio').first().click();
    await expect.poll(() => voice.now()).toMatch(/^I have read the section/);
    await page.goBack();
    await expect(page.locator('.learn-more')).toHaveCount(0);
    await expect.poll(() => voice.now()).toBeNull();
    await expect(audioButton(page)).toHaveAccessibleName('Play');
    expect(await step(page)).toBe(12);
    await audioButton(page).click();
    expect(await voice.now()).toMatch(/^Holy Mary/);
});

test('closing the chat without playing an answer does not stop the Rosary', async ({ page, context }) => {
    await startWithData(context, progressAt(12));
    await startPraying(page);
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await button(page, 'Learn More').click();
    await page.getByRole('button', { name: 'AI Chat' }).click();
    await page.goBack();
    await expect(page.locator('.learn-more')).toHaveCount(0);
    expect(await voice.now()).toMatch(/^Hail Mary/);
    await expect(audioButton(page)).toHaveAccessibleName('Stop');
});

test('R11: English to Spanish during a prayer keeps the place and changes the voice', async ({ page, context }) => {
    await startWithData(context, progressAt(12));
    await startPraying(page);
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await openSettingsWhilePraying(page);
    await page.locator('.settings-modal-v2').last().getByRole('button', { name: /Language/ }).click();
    await page.goBack();
    expect(await voice.now()).toMatch(/^Hail Mary/);
    await expect(page.locator('.prayer-text').first()).toContainText('Dios te salve, María');
    await voice.finish();
    expect(await voice.now()).toMatch(/^Santa María/);
    expect(await voice.manner()).toMatchObject({ lang: 'es-ES' });
    expect(await step(page)).toBe(12);
    await voice.finish();
    expect(await voice.now()).toMatch(/^Dios te salve/);
});

test('when the phone has no working voice, quick play stops and records nothing', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
        window.speechSynthesis.speak = (utterance) => {
            setTimeout(() => utterance.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent), 2);
        };
    });
    await button(page, 'Play Rosary').click();
    await expect(async () => {
        await page.clock.runFor(3_000);
        await expect(button(page, 'Play Rosary')).toBeVisible({ timeout: 10 });
    }).toPass({ intervals: [0], timeout: 20_000 });
    for (let wait = 0; wait < 5; wait++) await page.clock.runFor(30_000);
    expect(await step(page)).toBeLessThan(3);
    expect(await stored(page, 'rosary_prayer_history')).toBeNull();
});

test('the player of before can be switched on in the debug menu, and off again', async ({ page, context }) => {
    await startWithData(context, progressAt(12));
    await page.goto('/?debug=1');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Open Debug Console' }).last().click();
    const switchBox = page.getByLabel('New prayer player');
    await expect(switchBox).toBeChecked();
    await Promise.all([page.waitForEvent('load'), switchBox.click()]);
    expect(await page.evaluate(() => localStorage.getItem('prayer_engine_v2'))).toBe('false');

    // The old player still prays, on screen and as quick play.
    await startPraying(page);
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect.poll(() => voice.now()).toMatch(/^Hail Mary/);
    await voice.finish();
    await voice.finish();
    expect(await step(page)).toBe(13);
    await page.goBack();
    await expect.poll(() => voice.now(), 'it stops when the prayer is left, as before').toBeNull();
    await page.goBack();
    await button(page, 'Play Rosary').click();
    await expect.poll(() => voice.now()).toMatch(/^Hail Mary/);
    await voice.finish();
    expect(await voice.now()).toMatch(/^Holy Mary/);
    await voice.finish();
    expect(await step(page)).toBe(14);
});
