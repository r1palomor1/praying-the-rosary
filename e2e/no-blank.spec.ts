/** Phase 1.4: whatever fails, there is a message and a way to the Rosary, never a blank page. */
import type { Page } from '@playwright/test';
import { TODAY, expect, heavyUser, nextButton, openRosaryHome, progressAt, startPraying, startWithData, stepOnScreen, stored, test } from './app';

const MESSAGE = 'Something went wrong on this page.';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Replaces one file of the app with one that throws as soon as it is shown. */
const breakScreen = (page: Page, file: string, exports = ['default']) =>
    page.route(new RegExp(`/src/${file}(\\?|$)`), (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `const Broken = () => { throw new Error('Broken on purpose'); };\n${exports.map((name) => (name === 'default' ? 'export default Broken;' : `export const ${name} = Broken;`)).join('\n')}`,
        }));

test.describe('a screen that fails', () => {
    const screens: [address: string, file: string, open: string][] = [
        ['prayer-selection', 'components/PrayerSelectionScreen.tsx', '.mystery-card-title'],
        ['mysteries', 'components/MysteriesScreen.tsx', '.mystery-card-title'],
        ['prayers', 'components/PrayersScreen.tsx', '.mystery-card-title'],
        ['progress', 'components/ProgressScreen.tsx', '.mystery-card-title'],
        ['sacred-prayers', 'components/SacredPrayersScreen.tsx', '.mystery-card-title'],
        ['daily-readings', 'components/DailyReadingsScreen.tsx', '.mystery-card-title'],
        ['bible-in-year', 'components/BibleInYearScreen.tsx', '.mystery-card-title'],
        ['inspiration-ai', 'components/InspirationAIScreen.tsx', '.mystery-card-title'],
        // The first page of the Rosary itself: then the prayers open at once.
        ['home', 'components/HomeScreen.tsx', '.mystery-screen-container'],
        ['prayer', 'components/MysteryScreen.tsx', '.mystery-card-title'],
    ];
    for (const [address, file, rosary] of screens) {
        test(`${address}: a message, and the Rosary opens from it`, async ({ page, context }) => {
            await startWithData(context, {
                ...heavyUser,
                ...progressAt(12),
                rosary_prayer_progress_sacred_prayers: progressAt(5).rosary_prayer_progress_glorious.replace('glorious', 'sacred_prayers'),
            });
            await breakScreen(page, file);
            await page.goto(`/#/${address}`);
            await expect(page.getByRole('alert')).toContainText(MESSAGE);
            await expect(page.getByRole('alert')).toContainText('Your prayers are safe.');
            await button(page, 'Pray the Rosary').click();
            await expect(page.locator(rosary)).toBeVisible();
        });
    }

    test('the completion screens too', async ({ page, context }) => {
        await startWithData(context, { ...heavyUser, ...progressAt(90) });
        await breakScreen(page, 'components/CompletionScreen.tsx');
        await startPraying(page);
        await nextButton(page).click();
        await expect(page.getByRole('alert')).toContainText(MESSAGE);
        expect((await stored(page, 'rosary_prayer_history')).at(-1), 'the Rosary counts all the same').toEqual({ date: TODAY, mysteryType: 'glorious' });
        await button(page, 'Pray the Rosary').click();
        await expect(page.locator('.mystery-card-title')).toBeVisible();
    });

    test('Try again and Go home, in Spanish', async ({ page, context }) => {
        await startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language: 'es' }) });
        await breakScreen(page, 'components/BibleInYearScreen.tsx');
        await page.goto('/#/bible-in-year');
        const message = page.getByRole('alert');
        await expect(message).toContainText('Algo salió mal en esta página.');
        await expect(message).toContainText('Tus oraciones están a salvo.');
        await button(page, 'Intentar de nuevo').click();
        await expect(message).toBeVisible();
        await expect(button(page, 'Rezar el Rosario')).toBeVisible();
        await button(page, 'Ir al inicio').click();
        await expect(page.locator('button.prayer-card')).toHaveCount(5);
        await expect(message).toHaveCount(0);
    });

    test('its audio stops', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await breakScreen(page, 'components/BibleInYearScreen.tsx');
        await page.goto('/#/prayer-selection');
        await expect(page.locator('button.prayer-card')).toHaveCount(5);
        await page.evaluate(() => {
            (window as unknown as { cancelled: number }).cancelled = 0;
            window.speechSynthesis.cancel = () => { (window as unknown as { cancelled: number }).cancelled++; };
        });
        await page.locator('button.prayer-card', { hasText: 'BIBLE' }).click();
        await expect(page.getByRole('alert')).toBeVisible();
        expect(await page.evaluate(() => (window as unknown as { cancelled: number }).cancelled)).toBeGreaterThan(0);
    });
});

test('B-07: all 365 Bible days done and a start more than a year ago', async ({ page, context }) => {
    await startWithData(context, {
        ...heavyUser,
        bible_start_date: '2025-11-01',
        bible_completed_days: JSON.stringify(Array.from({ length: 365 }, (_, index) => index + 1)),
    });
    await page.goto('/');
    await page.locator('button.prayer-card', { hasText: 'BIBLE' }).click();
    await expect(page.getByRole('heading', { name: '365 Days of Grace' })).toBeVisible();
    await expect(page.locator('.bible-day-name')).toContainText('Day 365');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await button(page, 'Back').click();
    await openRosaryHome(page);
});

test('a page that cannot be downloaded: one reload, then the message, and Try again works', async ({ page, context }) => {
    await startWithData(context, heavyUser);
    let loads = 0;
    page.on('load', () => { loads++; });
    await page.goto('/');
    await expect(page.locator('button.prayer-card')).toHaveCount(5);
    const file = /\/src\/components\/InspirationAIScreen\.tsx/;
    await page.route(file, (route) => route.abort());
    await page.locator('button.prayer-card', { hasText: 'INSPIRATION' }).click();
    await expect(page.getByRole('alert')).toContainText(MESSAGE);
    expect(loads).toBe(2);
    await page.waitForTimeout(1000);
    expect(loads, 'it does not go on reloading').toBe(2);

    await page.unroute(file);
    await button(page, 'Try again').click();
    await expect(page.locator('.inspiration-title')).toBeVisible();
    // Everything opened well, so a later failed download may be tried once again.
    expect(await page.evaluate(() => sessionStorage.getItem('reloaded_after_failed_download'))).toBeNull();
});

test('the whole app fails: the message shows, and the Rosary opens from it', async ({ page, context }) => {
    await startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language: 'es' }) });
    const file = /\/src\/context\/ToastContext\.tsx/;
    await page.route(file, (route) => route.fulfill({
        contentType: 'text/javascript',
        body: `export const ToastProvider = () => { throw new Error('Broken on purpose'); }; export const useToast = () => ({});`,
    }));
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('Algo salió mal en esta página.');
    await page.unroute(file);
    await button(page, 'Rezar el Rosario').click();
    await expect(page.locator('.mystery-card-title')).toBeVisible();
    expect(await stored(page, 'rosary_prayer_history')).toEqual(JSON.parse(heavyUser.rosary_prayer_history));
});

test('when highlighting fails, the prayer goes on as plain text', async ({ page }) => {
    // Stands in for the prayer's view: it fails on highlighted text and shows plain text.
    await page.route(/\/src\/components\/CinematicMysteryView\.tsx/, (route) => route.fulfill({
        contentType: 'text/javascript',
        body: `export function CinematicMysteryView({ currentStep, renderTextWithHighlighting }) {
            if (typeof renderTextWithHighlighting('One. Two.') !== 'string') throw new Error('Broken on purpose');
            return 'PLAIN ' + currentStep.text;
        }`,
    }));
    await startPraying(page);
    // Speech that never ends, so highlighting stays on.
    await page.evaluate(() => { window.speechSynthesis.speak = () => {}; });
    await button(page, 'Play').first().click();
    const prayer = page.locator('.mystery-screen-container');
    await expect(prayer).toContainText('PLAIN');
    await expect(page.getByRole('alert')).toHaveCount(0);
    const before = await stepOnScreen(page);
    await nextButton(page).click();
    await expect(prayer).toContainText('PLAIN');
    expect((await stepOnScreen(page)).progress).not.toBe(before.progress);
});
