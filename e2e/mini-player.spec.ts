/** Phase 2.3: the voice goes on in Mysteries, Prayers and Progress, with a small player bar. */
import type { Page } from '@playwright/test';
import { TODAY, beadCount, expect, openRosaryHome, progressAt, startWithData, stepOnScreen, stored, takeOverSpeech, test } from './app';

const PROGRESS = 'rosary_prayer_progress_glorious';
const WORDS = {
    en: {
        hailMary: /^Hail Mary/, holyMary: /^Holy Mary/, count: (n: number) => `Hail Mary ${n} of 10`, place: '1st Glorious Mystery', stop: 'Stop',
        pause: 'Pause', play: 'Play', close: 'Stop and close', open: 'Back to the prayer: ', mysteries: 'Mysteries', prayers: 'Prayers', home: 'Home', progress: 'Progress', pray: 'Pray',
    },
    es: {
        hailMary: /^Dios te salve/, holyMary: /^Santa María/, count: (n: number) => `Ave María ${n} de 10`, place: '1.er Misterio Glorioso', stop: 'Detener',
        pause: 'Pausar', play: 'Reproducir', close: 'Detener y cerrar', open: 'Volver a la oración: ', mysteries: 'Misterios', prayers: 'Oraciones', home: 'Inicio', progress: 'Progreso', pray: 'Rezar',
    },
};
type Language = keyof typeof WORDS;

const bar = (page: Page) => page.locator('.mini-player.is-shown');
const inBar = (page: Page, name: string) => bar(page).getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.locator('.bottom-nav').getByRole('button', { name, exact: true });
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const step = async (page: Page) => (await stored(page, PROGRESS))?.currentStepIndex ?? 0;
const at = (address: string) => new RegExp(`#/${address}$`);
const settings = (language: Language, more = {}) => ({ rosary_settings: JSON.stringify({ language, prayerVoice: 'phone', ...more }) });
const hide = (page: Page, hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    Object.defineProperty(document, 'visibilityState', { value: value ? 'hidden' : 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

/** The voice prays the third Hail Mary of the first mystery, and the Rosary home is open. */
async function prayAndLeave(page: Page, language: Language = 'en', { data = {}, step: from = 10 } = {}) {
    await startWithData(page.context(), { ...settings(language), ...progressAt(from), ...data });
    await page.goto('/#/prayer');
    await expect(audioButton(page)).toBeVisible();
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect.poll(() => voice.now()).not.toBeNull();
    await page.goBack();
    await expect(page).toHaveURL(at('home'));
    return voice;
}

for (const language of ['en', 'es'] as const) {
    const t = WORDS[language];

    test(`${language}: the voice goes on without a break from the prayer to Mysteries, Prayers, Progress and Home, and back`, async ({ page }) => {
        const voice = await prayAndLeave(page, language);
        await expect(page.locator('.mini-player'), 'Home has its own button').toHaveCount(0);
        let hailMary = 3;
        for (const name of [t.mysteries, t.prayers]) {
            const before = [(await voice.said()).length, await voice.cancels()];
            await tab(page, name).click();
            await expect(bar(page)).toContainText(t.count(hailMary));
            await expect(bar(page)).toContainText(t.place);
            expect([(await voice.said()).length, await voice.cancels()], 'nothing is interrupted or said again').toEqual(before);
            expect(await voice.now()).toMatch(t.hailMary);
            await voice.finish();
            expect(await voice.now()).toMatch(t.holyMary);
            await voice.finish();
            hailMary++;
            await expect(bar(page)).toContainText(t.count(hailMary));
            expect(await step(page)).toBe(7 + hailMary);
        }
        const before = [(await voice.said()).length, await voice.cancels()];
        await tab(page, t.home).click();
        await expect(page).toHaveURL(at('home'));
        await expect(page.locator('.mini-player')).toHaveCount(0);
        await tab(page, t.progress).click();
        await expect(bar(page)).toContainText(t.count(5));
        expect([(await voice.said()).length, await voice.cancels()], 'nothing is interrupted or said again').toEqual(before);
        await voice.finish();
        const second = [(await voice.said()).length, await voice.cancels()];
        await inBar(page, `${t.open}${t.count(5)}, ${t.place}`).click();
        await expect(page).toHaveURL(at('prayer'));
        await expect(page.locator('.mini-player')).toHaveCount(0);
        await expect(audioButton(page)).toHaveAccessibleName(t.stop);
        await expect(beadCount(page)).toHaveText(t.count(5));
        expect(await voice.now()).toMatch(t.holyMary);
        expect([(await voice.said()).length, await voice.cancels()], 'nothing is interrupted or said again').toEqual(second);
        expect(await voice.atOnce()).toBe(0);
    });

    test(`${language}: pause, go on and close; the place is kept and nothing is recorded`, async ({ page }) => {
        const voice = await prayAndLeave(page, language);
        await tab(page, t.mysteries).click();
        await voice.finish();
        await inBar(page, t.pause).click();
        expect(await voice.now()).toBeNull();
        await page.waitForTimeout(700);
        expect(await voice.now()).toBeNull();
        await expect(bar(page), 'the bar stays').toContainText(t.count(3));

        // Also on the next page
        await tab(page, t.prayers).click();
        await inBar(page, t.play).click();
        expect(await voice.now(), 'it goes on with the interrupted words').toMatch(t.holyMary);

        await inBar(page, t.close).click();
        expect(await voice.now()).toBeNull();
        await expect(bar(page)).toHaveCount(0);
        await expect(tab(page, t.home), 'a keyboard goes on from here').toBeFocused();
        await tab(page, t.mysteries).click();
        await page.waitForTimeout(300);
        await expect(page.locator('.mini-player')).toBeHidden();
        expect(await step(page)).toBe(10);
        expect(await stored(page, 'rosary_prayer_history')).toBeNull();
        await tab(page, t.pray).click();
        await expect(beadCount(page)).toHaveText(t.count(3));
        await expect(audioButton(page)).toHaveAccessibleName(t.play);
    });
}

for (const name of ['Mysteries', 'Prayers', 'Progress']) {
    test(`${name}: Pray goes on with the voice`, async ({ page }) => {
        const voice = await prayAndLeave(page);
        await tab(page, name).click();
        await expect(bar(page)).toBeVisible();
        await tab(page, 'Pray').click();
        await expect(page).toHaveURL(at('prayer'));
        await expect(audioButton(page)).toHaveAccessibleName('Stop');
        expect(await voice.now()).toMatch(/^Hail Mary/);
        expect((await voice.said()).length).toBe(1);
    });

    test(`${name}: the bar comes in one calm movement and then stands still on the buttons`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        const voice = await prayAndLeave(page);
        // The page has been loaded, so that only the bar is new
        await tab(page, name).click();
        await expect(bar(page)).toBeVisible();
        await page.goBack();
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.evaluate(() => {
            const frames: { top: number; opacity: number; nav: number; page: number }[] = [];
            Object.assign(window, { frames_: frames });
            const note = () => {
                const [player, nav, behind] = ['.mini-player', '.bottom-nav', '.app-container'].map((selector) => document.querySelector(selector));
                if (player && nav && behind) frames.push({ top: player.getBoundingClientRect().top, opacity: Number(getComputedStyle(player).opacity), nav: nav.getBoundingClientRect().top, page: behind.getBoundingClientRect().top });
                requestAnimationFrame(note);
            };
            requestAnimationFrame(note);
        });
        const read = () => page.evaluate(() => (window as unknown as { frames_: { top: number; opacity: number; nav: number; page: number }[] }).frames_);
        await tab(page, name).click();
        await page.waitForTimeout(700);
        const frames = await read();
        const last = frames[frames.length - 1];
        expect(frames.length).toBeGreaterThan(10);
        expect(frames.filter(({ opacity }) => opacity > 0 && opacity < 1).length, 'it fades in').toBeGreaterThan(5);
        for (const [i, frame] of frames.entries()) {
            const before = frames[i - 1] ?? frame;
            expect(frame.top, 'it only goes up').toBeLessThanOrEqual(before.top + 0.01);
            expect(frame.opacity, 'it only becomes clearer').toBeGreaterThanOrEqual(before.opacity - 0.001);
            expect([frame.nav, frame.page], 'nothing else moves').toEqual([last.nav, last.page]);
        }
        expect(frames[0].top - last.top).toBeLessThanOrEqual(12.1);
        expect(last.top + 60 + 8, 'it stands just above the buttons').toBeCloseTo(last.nav, 0);

        // The next prayers change only its words
        const seen = frames.length;
        await voice.finish();
        await voice.finish();
        await expect(bar(page)).toContainText('Hail Mary 4 of 10');
        for (const frame of (await read()).slice(seen)) expect(frame).toEqual(last);

        // Closed, it only fades
        const shown = (await read()).length;
        await inBar(page, 'Stop and close').click();
        await page.waitForTimeout(400);
        const leaving = (await read()).slice(shown);
        for (const [i, frame] of leaving.entries()) {
            expect(frame.top).toBeCloseTo(last.top, 1);
            if (i) expect(frame.opacity === 1 || frame.opacity <= leaving[i - 1].opacity + 0.001, 'it only fades').toBe(true);
        }
        await expect(page.locator('.mini-player')).toBeHidden();
    });
}

test('from one page to the next the bar stands still, and with reduced motion it is simply there', async ({ page }) => {
    await prayAndLeave(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await tab(page, 'Mysteries').click();
    await expect(bar(page)).toBeVisible();
    expect(await bar(page).evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(400);
    const place = await bar(page).boundingBox();
    await tab(page, 'Prayers').click();
    await expect(page).toHaveURL(at('prayers'));
    expect(await bar(page).evaluate((element) => element.getAnimations().length), 'it does not come in again').toBe(0);
    expect(await bar(page).boundingBox()).toEqual(place);
});

for (const [width, height, fontSize] of [[375, 812, 'normal'], [375, 812, 'xl'], [320, 568, 'xl'], [690, 829, 'normal'], [768, 1024, 'large'], [1280, 800, 'normal']] as const) {
    test(`${width}x${height}, ${fontSize} text: it covers neither the buttons nor the end of a page`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await prayAndLeave(page, 'es', { data: settings('es', { fontSize }) });
        for (const name of ['Misterios', 'Oraciones', 'Inicio', 'Progreso']) {
            await tab(page, name).click();
            if (name === 'Inicio') continue;
            await expect(bar(page)).toBeVisible();
            await page.waitForTimeout(400);
            await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
            const [player, nav] = [(await bar(page).boundingBox())!, (await page.locator('.bottom-nav').boundingBox())!];
            expect(player.y + player.height).toBeLessThanOrEqual(nav.y);
            expect(player.y + player.height).toBeGreaterThan(nav.y - 10);
            expect(player.x).toBeGreaterThanOrEqual(0);
            expect(player.x + player.width).toBeLessThanOrEqual(width);
            // The page may still be on its way, and grow after it was scrolled
            await expect.poll(() => page.evaluate(() => {
                window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
                return Math.max(...[...document.querySelectorAll('main *')].map((element) => element.getBoundingClientRect().bottom));
            }), `${name}: the end of the page can be read`).toBeLessThanOrEqual(player.y);
            const words = bar(page).locator('strong');
            expect(await words.evaluate((element) => element.scrollWidth <= element.clientWidth), 'the count is not cut off').toBe(true);
            for (const button of await bar(page).getByRole('button').all()) {
                const box = (await button.boundingBox())!;
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
            }
        }
    });
}

test('when the voice does not pray, there is no bar', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await page.locator('.play-all-btn-large').click();
    expect(await voice.now()).toBeNull();
    for (const name of ['Mysteries', 'Prayers']) {
        await tab(page, name).click();
        await page.waitForTimeout(300);
        await expect(page.locator('.mini-player')).toHaveCount(0);
    }
});

test('other mysteries are chosen: the voice stops, and Home belongs to them', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await tab(page, 'Mysteries').click();
    await expect(bar(page)).toBeVisible();
    await page.locator('.mystery-card-btn', { hasText: 'Joyful' }).click();
    await expect(page).toHaveURL(at('home'));
    await expect(page.locator('.mystery-card-title')).toHaveText('The Joyful Mysteries');
    expect(await voice.now()).toBeNull();
    await expect(page.locator('.play-all-btn-large')).toHaveAccessibleName('Continuous Audio');
    await tab(page, 'Mysteries').click();
    await page.waitForTimeout(300);
    await expect(page.locator('.mini-player')).toHaveCount(0);
    expect(await step(page)).toBe(10);

    // Those that were being prayed go on where they were
    await page.locator('.mystery-card-btn', { hasText: 'Glorious' }).click();
    await expect(beadCount(page)).toHaveText('Hail Mary 3 of 10');
});

test('the same mysteries are chosen in Mysteries: the prayer opens and the voice goes on', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await tab(page, 'Mysteries').click();
    await page.locator('.mystery-card-btn', { hasText: 'Glorious' }).click();
    await expect(audioButton(page)).toHaveAccessibleName('Stop');
    expect((await voice.said()).length).toBe(1);
});

test('Mysteries counts along; cleared progress takes the bar away', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await tab(page, 'Mysteries').click();
    const badge = page.locator('.mystery-badge-progress');
    const before = parseInt((await badge.textContent())!);
    for (let prayer = 0; prayer < 4; prayer++) await voice.finish();
    expect(parseInt((await badge.textContent())!)).toBeGreaterThan(before);
    await page.getByRole('button', { name: 'Clear progress' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(bar(page)).toHaveCount(0);
    expect(await voice.now()).toBeNull();
    expect(await step(page)).toBe(0);
});

test('the Rosary ends while Prayers is open: it is recorded once, blessed, and the bar goes away', async ({ page }) => {
    const voice = await prayAndLeave(page, 'en', { step: 90 });
    await tab(page, 'Prayers').click();
    await expect(bar(page)).toContainText('Closing prayers');
    await voice.finishUntil(/^You have completed the Holy Rosary/);
    await expect(page.locator('.completion-button')).toBeDisabled();
    expect(await stored(page, 'rosary_prayer_history')).toEqual([{ date: TODAY, mysteryType: 'glorious' }]);
    await expect(bar(page)).toBeVisible();
    await voice.finish();
    await expect(bar(page)).toHaveCount(0);
    await expect(page).toHaveURL(at('prayers'));
    expect(await stored(page, 'rosary_prayer_history')).toHaveLength(1);
});

test("last night's Rosary, paused in the bar, goes on there; closed, Home shows today's again", async ({ page, context }) => {
    await context.clock.setSystemTime('2026-12-24T09:00:00-06:00');
    await startWithData(context, {
        ...settings('en'),
        [PROGRESS]: JSON.stringify({ mysteryType: 'glorious', currentStepIndex: 40, date: TODAY, language: 'en', savedAt: Date.parse('2026-12-23T22:00:00-06:00') }),
    });
    await openRosaryHome(page);
    await expect(page.locator('.mystery-card-title')).toHaveText('The Luminous Mysteries');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const voice = await takeOverSpeech(page);
    await expect(page.locator('.prayer-title')).toBeVisible();
    const { title } = await stepOnScreen(page);
    await audioButton(page).click();
    await page.goBack();
    await tab(page, 'Mysteries').click();
    await inBar(page, 'Pause').click();
    await inBar(page, 'Play').click();
    expect(await voice.now()).not.toBeNull();
    await inBar(page, 'Pause').click();
    await bar(page).getByRole('button').first().click();
    await expect.poll(async () => (await stepOnScreen(page)).title).toBe(title);
    await audioButton(page).click();
    await page.goBack();
    await tab(page, 'Mysteries').click();
    await inBar(page, 'Stop and close').click();
    await tab(page, 'Home').click();
    await expect(page.locator('.mystery-card-title')).toHaveText('The Luminous Mysteries');
});

test('the voice of the phone pauses when the phone is locked, and goes on from the bar', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await tab(page, 'Progress').click();
    await voice.finish();
    await hide(page, true);
    expect(await voice.now()).toBeNull();
    await hide(page, false);
    await inBar(page, 'Play').click();
    expect(await voice.now()).toMatch(/^Holy Mary/);
    expect(await step(page)).toBe(10);
});

test('with the keyboard: every button of the bar is reached and works', async ({ page }) => {
    const voice = await prayAndLeave(page);
    await tab(page, 'Mysteries').click();
    await expect(bar(page)).toBeVisible();
    await tab(page, 'Pray').focus();
    await page.keyboard.press('Tab');
    await expect(bar(page).getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    expect(await voice.now()).toBeNull();
    await expect(inBar(page, 'Play')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(at('prayer'));
});

test.describe('with the recordings', () => {
    test.use({ recordings: true });
    test('a locked phone prays on while Mysteries is open', async ({ page }) => {
        await startWithData(page.context(), { rosary_settings: JSON.stringify({ language: 'en', speechRate: 1.3 }), ...progressAt(5) });
        await page.goto('/#/prayer');
        await audioButton(page).click();
        await page.goBack();
        await tab(page, 'Mysteries').click();
        await expect(inBar(page, 'Pause')).toBeVisible();
        await hide(page, true);
        await expect.poll(() => step(page), { timeout: 30_000 }).toBeGreaterThan(5);
        expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toContain('1st Glorious Mystery');
        await expect(inBar(page, 'Pause')).toBeVisible();
    });
});
