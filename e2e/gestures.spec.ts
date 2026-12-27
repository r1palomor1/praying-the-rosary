/** T2.3.3: pray with your thumb, eyes closed. The fingers are real touches, so the browser decides itself what scrolls. */
import type { Page } from '@playwright/test';
import { beadCount, expect, openOptions, openSettingsWhilePraying, progressAt, setOption, startPraying, startWithData, stored, takeOverSpeech, test } from './app';

test.use({ hasTouch: true });

const step = async (page: Page) => (await stored(page, 'rosary_prayer_progress_glorious'))?.currentStepIndex;
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const words = (page: Page) => page.locator('.prayer-words');
const offset = (page: Page) => words(page).evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).e);

const open = async (page: Page, index: number, settings: object = {}) => {
    await page.addInitScript(() => {
        const felt: unknown[] = [];
        Object.assign(window, { felt });
        navigator.vibrate = (pattern) => felt.push(pattern) > 0;
    });
    await startWithData(page.context(), { ...progressAt(index), rosary_settings: JSON.stringify({ language: 'en', ...settings }) });
    await page.goto('/#/prayer');
    await expect(words(page)).toBeVisible();
};
const felt = (page: Page) => page.evaluate(() => (window as unknown as { felt: unknown[] }).felt);

type Point = [x: number, y: number];

/** Fingers on the glass. Each moves from its first point to its last one. */
async function touch(page: Page, fingers: [from: Point, to: Point][], { lifts = true, moves = 8 } = {}) {
    const phone = await page.context().newCDPSession(page);
    const points = (part: number) => fingers.map(([[x, y], [toX, toY]], id) => ({ id, x: x + (toX - x) * part, y: y + (toY - y) * part }));
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
    for (let move = 1; move <= moves; move++) await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(move / moves) });
    if (lifts) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return () => phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const swipe = (page: Page, from: Point, to: Point) => touch(page, [[from, to]]);
const left = (page: Page) => swipe(page, [290, 420], [110, 430]);
const right = (page: Page) => swipe(page, [110, 420], [290, 430]);

for (const mysteryLayout of ['cinematic', 'classic'] as const) {
    test(`${mysteryLayout}: a whole decade is prayed without looking`, async ({ page }) => {
        await open(page, 6, { mysteryLayout, beadVibration: true });
        for (let prayer = 7; prayer <= 21; prayer++) {
            await left(page);
            await expect.poll(() => step(page)).toBe(prayer);
        }
        // Two for the Our Father, one for each Hail Mary, a long one at the end
        expect(await felt(page)).toEqual([[80, 140, 80], ...Array(10).fill(80), 450]);
        await right(page);
        await expect.poll(() => step(page)).toBe(20);
    });
}

test('the words follow the finger, and return when it does not go far', async ({ page }) => {
    await open(page, 12);
    const lift = await touch(page, [[[250, 420], [190, 422]]], { lifts: false });
    await expect.poll(() => offset(page)).toBeCloseTo(-60, 0);
    await page.waitForTimeout(400);
    await lift();
    await expect.poll(() => offset(page)).toBe(0);
    expect(await step(page)).toBe(12);
    await expect(words(page)).toHaveCSS('opacity', '1');

    // A quick flick is enough
    await touch(page, [[[250, 420], [200, 420]]], { moves: 2 });
    await expect.poll(() => step(page)).toBe(13);
});

test('a swipe is one calm movement: the prayer leaves, the next one arrives, and nothing else moves', async ({ page }) => {
    await open(page, 12);
    await page.evaluate(() => {
        const frames: { x: number; opacity: number; count: string; dock: number; wide: number }[] = [];
        Object.assign(window, { frames_: frames });
        const note = () => {
            const style = getComputedStyle(document.querySelector('.prayer-words')!);
            frames.push({ x: new DOMMatrix(style.transform).e, opacity: Number(style.opacity), count: document.querySelector('.bead-string-count')!.textContent!, dock: document.querySelector('.bead-string-decades')!.getBoundingClientRect().left, wide: document.documentElement.scrollWidth + document.querySelector('.cinematic-content')!.scrollLeft });
            requestAnimationFrame(note);
        };
        requestAnimationFrame(note);
    });
    await left(page);
    await expect(beadCount(page)).toHaveText('Hail Mary 6 of 10');
    await page.waitForTimeout(400);
    const frames = await page.evaluate(() => (window as unknown as { frames_: { x: number; opacity: number; count: string; dock: number; wide: number }[] }).frames_);
    const before = frames.filter(({ count }) => count === 'Hail Mary 5 of 10');
    const after = frames.filter(({ count }) => count === 'Hail Mary 6 of 10');
    for (const [i, { x, opacity }] of before.entries()) if (i) {
        expect(x).toBeLessThanOrEqual(before[i - 1].x);
        expect(opacity).toBeLessThanOrEqual(before[i - 1].opacity);
    }
    expect(before[before.length - 1].opacity, 'the words have gone before others come').toBeLessThan(0.35);
    for (const [i, { x, opacity }] of after.entries()) if (i) {
        expect(x).toBeLessThanOrEqual(after[i - 1].x);
        expect(opacity).toBeGreaterThanOrEqual(after[i - 1].opacity);
    }
    expect(after[0].x).toBeGreaterThan(20);
    expect(after[0].opacity).toBeLessThan(0.35);
    expect(after[after.length - 1]).toMatchObject({ x: 0, opacity: 1 });
    expect(after.length).toBeGreaterThan(10);
    expect(new Set(frames.map(({ dock, wide }) => `${dock}/${wide}`)).size).toBe(1);
});

test('a swipe over the beads, where the thumb lies, also turns', async ({ page }) => {
    await open(page, 12);
    const string = page.locator('.bead-string-room');
    const { y, height } = (await string.boundingBox())!;
    const before = await string.evaluate((element) => element.scrollLeft);
    await swipe(page, [300, y + height / 2], [120, y + height / 2]);
    await expect.poll(() => step(page)).toBe(13);
    // On by one bead, as with every other way to go on
    await expect.poll(() => string.evaluate((element) => element.scrollLeft)).toBeCloseTo(before + 46, 0);
});

test('scrolling, the edge of the screen, two fingers and the mouse do not turn to another prayer', async ({ page }) => {
    await open(page, 12, { mysteryLayout: 'classic' });
    const scrolled = () => page.evaluate(() => scrollY);
    // Up, and then to the side
    await touch(page, [[[250, 500], [230, 300]]]);
    await expect.poll(scrolled).toBeGreaterThan(50);
    await touch(page, [[[200, 300], [205, 600]]]);
    await expect.poll(scrolled).toBe(0);

    await swipe(page, [20, 300], [260, 300]);
    await swipe(page, [356, 300], [80, 300]);

    await touch(page, [[[250, 300], [100, 300]], [[280, 500], [120, 500]]]);

    await page.mouse.move(290, 300);
    await page.mouse.down();
    await page.mouse.move(90, 300, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(await step(page)).toBe(12);
    expect(await offset(page)).toBe(0);
});

test('in the Litany the finger scrolls, and a swipe still turns', async ({ page }) => {
    await open(page, 87);
    const content = page.locator('.cinematic-content');
    await touch(page, [[[200, 600], [215, 350]]]);
    await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
    expect(await step(page)).toBe(87);
    await left(page);
    await expect.poll(() => step(page)).toBe(88);
});

test('a swipe stops the voice, as Next does, and before the first prayer there is nothing', async ({ page }) => {
    await startPraying(page);
    await right(page);
    await page.waitForTimeout(400);
    await expect(words(page)).toHaveCSS('opacity', '1');
    expect(await offset(page)).toBe(0);
    expect(await words(page).textContent()).toMatch(/^Sign of the Cross/i);
    await takeOverSpeech(page);
    await audioButton(page).tap();
    await expect(audioButton(page)).toHaveAccessibleName('Stop');
    await left(page);
    await expect.poll(() => step(page)).toBe(1);
    await expect(audioButton(page)).toHaveAccessibleName('Play');
});

for (const mysteryLayout of ['cinematic', 'classic'] as const) {
    test(`${mysteryLayout}: with the text hidden a tap on the picture goes on, but not while the voice prays`, async ({ page }) => {
        await open(page, 12, { mysteryLayout });
        await page.touchscreen.tap(190, 200);
        await page.waitForTimeout(300);
        expect(await step(page), 'with the text shown a tap does nothing').toBe(12);

        await setOption(page, /^Prayer text/, false);
        expect(await step(page)).toBe(12);
        const picture = async () => {
            const box = (await page.locator('.mystery-art').boundingBox())!;
            await page.touchscreen.tap(190, box.y + 150);
        };
        await picture();
        await expect.poll(() => step(page)).toBe(13);
        await picture();
        await expect.poll(() => step(page)).toBe(14);
        await page.locator('.prayer-fruit button').tap();
        await page.waitForTimeout(200);
        expect(await step(page), 'a button keeps its own meaning').toBe(14);

        const voice = await takeOverSpeech(page);
        await audioButton(page).tap();
        await page.clock.runFor(7_000);
        const place = page.locator('.prayer-header-place');
        await expect(place).toHaveCSS('opacity', '0.4');
        await picture();
        await expect(place).toHaveCSS('opacity', '1');
        expect(await step(page)).toBe(14);
        await expect(audioButton(page)).toHaveAccessibleName('Stop');
        expect(await voice.now()).toMatch(/^Hail Mary/);
    });
}

test('in the Litany a tap does nothing, also with the text hidden', async ({ page }) => {
    await open(page, 86);
    await setOption(page, /^Prayer text/, false);
    await page.touchscreen.tap(190, 200);
    await expect.poll(() => step(page)).toBe(87);
    await page.touchscreen.tap(190, 200);
    await page.touchscreen.tap(190, 500);
    await page.waitForTimeout(300);
    expect(await step(page)).toBe(87);
});

const SETTING = { en: /^Bead vibration/, es: /^Vibración en las cuentas/ };
for (const language of ['en', 'es'] as const) {
    test(`${language}: vibration is off at first, can be switched on, and is kept`, async ({ page }) => {
        await open(page, 7, { language });
        await left(page);
        await expect.poll(() => step(page)).toBe(8);
        expect(await felt(page)).toEqual([]);

        await openSettingsWhilePraying(page);
        const setting = page.getByRole('switch', { name: SETTING[language] });
        await expect(setting).not.toBeChecked();
        await setting.setChecked(true);
        expect(await felt(page), 'it is felt at once').toEqual([80]);
        expect((await stored(page, 'rosary_settings')).beadVibration).toBe(true);
        await page.goBack();
        await expect(page.locator('dialog[open]')).toHaveCount(0);

        // Also when the voice goes on by itself
        const voice = await takeOverSpeech(page);
        await audioButton(page).tap();
        await expect.poll(voice.now).not.toBeNull();
        await voice.finish();
        await voice.finish();
        await expect.poll(() => step(page)).toBe(9);
        expect(await felt(page)).toEqual([80, 80]);

        await page.reload();
        await expect(words(page)).toBeVisible();
        expect(await felt(page), 'not the prayer with which the screen opens').toEqual([]);
    });
}

test('where the browser cannot vibrate, as on an iPhone, the setting is not there', async ({ page, context }) => {
    await page.addInitScript(() => { delete (Navigator.prototype as { vibrate?: unknown }).vibrate; });
    await startWithData(context, { ...progressAt(7), rosary_settings: JSON.stringify({ language: 'en', beadVibration: true }) });
    await page.goto('/#/prayer');
    await expect(words(page)).toBeVisible();
    await left(page);
    await expect.poll(() => step(page)).toBe(8);
    await openSettingsWhilePraying(page);
    await expect(page.getByRole('switch', { name: 'Keep screen on while praying' })).toBeVisible();
    await expect(page.getByRole('switch', { name: SETTING.en })).toHaveCount(0);
});

test('with reduced motion the swipe works, and the words do not move', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 12);
    const lift = await touch(page, [[[290, 420], [110, 420]]], { lifts: false });
    expect(await offset(page)).toBe(0);
    await lift();
    await expect.poll(() => step(page)).toBe(13);
    expect(await words(page).evaluate((element) => element.getAnimations().length)).toBe(0);
});

test('how to swipe is written in the options', async ({ page }) => {
    await open(page, 12, { language: 'es' });
    await openOptions(page);
    await expect(page.locator('.prayer-options')).toContainText('Desliza a la izquierda para la oración siguiente');
});
