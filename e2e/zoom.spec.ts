/** Two fingers never change the size of the app, for example while a hand swipes over the screen for a screenshot. */
import type { Page } from '@playwright/test';
import { expect, openSettingsWhilePraying, progressAt, startWithData, test } from './app';

test.use({ hasTouch: true, isMobile: true });

const size = (page: Page) => page.evaluate(() => window.visualViewport!.scale);
/** Two real fingers, from so far apart to so far apart. `synthesizePinchGesture` of the browser does nothing here. */
async function pinch(page: Page, from: number, to: number) {
    const phone = await page.context().newCDPSession(page);
    const fingers = (apart: number) => [-1, 1].map((side, id) => ({ id, x: 190 + side * 10, y: 420 + (side * apart) / 2 }));
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(from) });
    for (let move = 1; move <= 12; move++) {
        await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(from + ((to - from) * move) / 12) });
        await page.waitForTimeout(16);
    }
    await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
}

test('this test can see a zoom: a page without the lock becomes larger', async ({ page }) => {
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><p style="height: 2000px">x</p>');
    await pinch(page, 80, 300);
    expect(await size(page)).toBeGreaterThan(1.5);
});

/** A browser may ignore the lock of a page. The one of Samsung does, unless a person changes that in its settings. */
async function ignoreTheLock(page: Page) {
    await page.route(/\/(#.*)?$/, async (route) => {
        const answer = await route.fetch();
        const body = (await answer.text()).replace(', maximum-scale=1.0, user-scalable=no', '').replace('</head>', '<style>* { touch-action: auto !important; }</style></head>');
        await route.fulfill({ response: answer, body });
    });
}

for (const [name, address, ready, open] of [
    ['Home', '', 'button.prayer-card'],
    ['the Rosary page', '#/home', '.bottom-nav'],
    ['the prayer screen', '#/prayer', '.prayer-words'],
    ['Settings while praying', '#/prayer', '.prayer-words', openSettingsWhilePraying],
    ['Daily Readings', '#/daily-readings', '.readings-part-open'],
    ['the Bible', '#/bible-in-year', '.bible-chapter'],
    ['a chapter of the Bible', '#/bible-in-year', '.bible-chapter', async (page: Page) => page.locator('.bible-chapter').first().click()],
] as [string, string, string, ((page: Page) => Promise<unknown>)?][]) for (const browser of ['any browser', 'one that ignores the lock']) {
    test(`${name}, ${browser}: a pinch changes nothing`, async ({ page, context }) => {
        if (browser !== 'any browser') await ignoreTheLock(page);
        await startWithData(context, { ...progressAt(9), rosary_settings: JSON.stringify({ language: 'en' }) });
        await page.goto(`/${address}`);
        await expect(page.locator(ready).first()).toBeVisible();
        await open?.(page);
        const before = await size(page);
        await pinch(page, 80, 300);
        expect(await size(page), 'larger').toBe(before);
        await pinch(page, 300, 80);
        expect(await size(page), 'smaller').toBe(before);
    });
}

test('a second finger in the middle of scrolling does not zoom either, and one finger scrolls as before', async ({ page, context }) => {
    await ignoreTheLock(page);
    await page.setViewportSize({ width: 375, height: 560 }); // So that there is something to scroll
    await startWithData(context, { rosary_settings: JSON.stringify({ language: 'en' }) });
    await page.goto('/#/bible-in-year');
    await expect(page.locator('.bible-chapter').first()).toBeVisible();
    const phone = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...fingers: [x: number, y: number][]) =>
        phone.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([x, y], id) => ({ id, x, y })) });
    await touch('touchStart', [180, 520]);
    for (let y = 510; y >= 400; y -= 10) {
        await touch('touchMove', [180, y]);
        await page.waitForTimeout(16);
    }
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    await touch('touchStart', [180, 400], [200, 440]);
    for (let apart = 20; apart <= 220; apart += 20) {
        await touch('touchMove', [180, 400 - apart], [200, 440 + apart / 2]);
        await page.waitForTimeout(16);
    }
    await touch('touchEnd');
    await page.waitForTimeout(200);
    expect(await size(page)).toBe(1);
});
