/** Phase 6.1: every window behaves the same, because all of them are the same Dialog or Sheet. */
import type { Locator, Page } from '@playwright/test';
import { expect, heavyUser, progressAt, settingsWindow, startWithData, test } from './app';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).first();
/** The window that was opened last. */
const front = (page: Page) => page.locator('dialog[open]').last();

const fromSettings = (...names: RegExp[]) => async (page: Page) => {
    await button(page, /^(Settings|Configuración)$/).click();
    for (const name of names) await settingsWindow(page).getByRole('button', { name }).first().click();
};
const DATA = /^(Data Management|Gestión de Datos)/;

interface Opened { address: string; open: (page: Page) => Promise<unknown>; staysOpen?: boolean; data?: Record<string, string> }
const WINDOWS: Record<string, Opened> = {
    Settings: { address: 'home', open: fromSettings() },
    'text size': { address: 'home', open: fromSettings(/^(Text Size|Tamaño)/) },
    announcement: { address: 'home', open: fromSettings(/^(Mystery Announcement|Anuncio)/) },
    'start dates': { address: 'home', open: fromSettings(/^EDIT/) },
    version: { address: 'home', open: fromSettings(/^(View version|Ver información)/) },
    voices: { address: 'home', open: fromSettings(/^(Voices|Voces)/), staysOpen: true },
    'prayers for offline': { address: 'home', open: fromSettings(/^(Download prayers|Descargar oraciones)/), staysOpen: true },
    import: { address: 'home', open: fromSettings(DATA, /^(Import Data|Importar Datos)/), staysOpen: true },
    'restore points': { address: 'home', open: fromSettings(DATA, /^(Restore points|Puntos de)/), staysOpen: true },
    'past journeys': { address: 'home', open: fromSettings(DATA, /^(Past journeys|Recorridos)/), staysOpen: true },
    'Learn More': { address: 'home', open: (page) => button(page, /^(Learn More|Profundizar)$/).click() },
    'Learn More in a prayer': { address: 'prayer', open: (page) => button(page, /^(Learn More|Profundizar)$/).click() },
    'a question': { address: 'mysteries', open: (page) => button(page, /^(Clear All Progress|Borrar Todo el Progreso)$/).click() },
    'a day': { address: 'progress', open: (page) => page.getByRole('button', { name: /^20 (December|Diciembre),/ }).click() },
    'the AI chat': { address: 'prayer-selection', open: (page) => button(page, /^(Ask AI Companion|Preguntar al Compañero IA)$/).click() },
    'AI topics': { address: 'daily-readings', open: (page) => button(page, /^(Ask AI Companion|Preguntar al Compañero IA)$/).click() },
    'Sacred progress': { address: 'sacred-prayers', open: (page) => button(page, /^(Progress|Progreso)$/).click() },
    'Bible progress': { address: 'bible-in-year', open: (page) => button(page, /^(View Progress|Ver progreso)$/).click() },
};

const start = async (page: Page, { address, open }: Opened, data: Record<string, string> = {}) => {
    await startWithData(page.context(), {
        ...heavyUser, ...progressAt(12), ...data,
        rosary_prayer_progress_sacred_prayers: JSON.stringify({ mysteryType: 'sacred_prayers', currentStepIndex: 3, date: '2026-12-23', language: 'en' }),
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/#/${address}`);
    await expect(page.locator('.loading-screen')).toHaveCount(0);
    await open(page);
    await expect(front(page)).toBeVisible();
};
const inLanguage = (language: string, more = {}) => ({ rosary_settings: JSON.stringify({ ...JSON.parse(heavyUser.rosary_settings), language, ...more }) });
const hasFocus = (window: Locator) => window.evaluate((element) => element.contains(document.activeElement));

for (const [name, opened] of Object.entries(WINDOWS)) {
    test(`${name}: the focus stays in it, the page stands still, and Escape gives the focus back`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        await start(page, opened);
        const shown = front(page);
        const count = await page.locator('dialog[open]').count();
        await expect(shown).toHaveAttribute('aria-labelledby', /./);
        await expect(shown, 'it has a name').toHaveAccessibleName(/\S/);
        expect(await hasFocus(shown)).toBe(true);
        for (let presses = 0; presses < 12; presses++) {
            await page.keyboard.press('Tab');
            // Between the last and the first control the focus can be on the browser itself
            expect(await shown.evaluate((element) => element.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
        }

        const place = await page.evaluate(() => window.scrollY);
        await page.mouse.move(187, 6);
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(50);
        expect(await page.evaluate(() => window.scrollY)).toBe(place);

        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toHaveCount(count - 1);
        await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'the button that opened it has the focus').toBe('BUTTON');
        if (count === 1) expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
    });

    test(`${name}: a tap beside it ${opened.staysOpen ? 'does not close it' : 'closes it'}`, async ({ page }) => {
        test.skip(name === 'Settings', 'it covers the whole screen');
        await page.setViewportSize({ width: 375, height: 812 });
        await start(page, opened);
        const count = await page.locator('dialog[open]').count();
        // Pressed inside and released outside, for example while selecting text: that is not a tap beside it
        await front(page).getByRole('heading').first().hover();
        await page.mouse.down();
        await page.mouse.move(187, 5);
        await page.mouse.up();
        await expect(page.locator('dialog[open]')).toHaveCount(count);
        await page.mouse.click(187, 5);
        await expect(page.locator('dialog[open]')).toHaveCount(opened.staysOpen ? count : count - 1);
    });
}

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        test.use({ savedLanguage: language });

        for (const [name, opened] of Object.entries(WINDOWS)) {
            test(`${name}: fits with the largest text, and its buttons are large enough for a finger`, async ({ page }) => {
                await page.setViewportSize({ width: 360, height: 740 });
                await start(page, opened, inLanguage(language, { fontSize: 'xl' }));
                const window = front(page);
                const found = await window.evaluate((element) => {
                    const panel = element.querySelector('.ui-window-panel')!.getBoundingClientRect();
                    const visible = [...element.querySelectorAll<HTMLElement>('*')].filter((one) => one.closest('dialog') === element && one.checkVisibility?.() && one.getBoundingClientRect().width > 1);
                    const about = (one: HTMLElement) => `${one.tagName} ${one.className} "${(one.textContent ?? '').slice(0, 30)}"`;
                    const words = (one: Element) => { const range = document.createRange(); range.selectNodeContents(one); return range.getBoundingClientRect(); };
                    const title = element.querySelector('.ui-screen-title');
                    const beside = element.querySelector('.ui-screen-header-buttons');
                    return {
                        titleIsCovered: !!title && !!beside && words(title).right > beside.getBoundingClientRect().left,
                        shrunkenIcons: [...element.querySelectorAll('.ui-button > svg')].filter((one) => one.getBoundingClientRect().width < 14).length,
                        outside: panel.left < 0 || panel.right > innerWidth || panel.top < 0 || panel.bottom > innerHeight + 1,
                        tooWide: visible.filter((one) => {
                            const box = one.getBoundingClientRect();
                            return !one.closest('.ai-saved-filter-scroll') && (box.right > panel.right + 1 || box.left < panel.left - 1);
                        }).map(about),
                        tooSmall: visible.filter((one) => /ui-|settings-/.test(one.className.toString()) && one.matches('button, select, input') && one.getBoundingClientRect().height < 43.5).map(about),
                    };
                });
                expect(found).toEqual({ titleIsCovered: false, shrunkenIcons: 0, outside: false, tooWide: [], tooSmall: [] });
            });
        }

        test('a message is in front of the windows', async ({ page }) => {
            await start(page, WINDOWS.voices, inLanguage(language));
            await page.evaluate(() => window.dispatchEvent(new Event('rosary:storage-full')));
            const message = page.locator('.toast-message');
            await expect(message).toContainText(language === 'en' ? 'storage for this app is full' : 'está lleno');
            await page.clock.runFor(500);
            expect(await message.evaluate((element) => element.closest('dialog') === [...document.querySelectorAll('dialog[open]')].pop())).toBe(true);
            // It stays when the window under it is closed
            await page.keyboard.press('Escape');
            await page.keyboard.press('Escape');
            await expect(page.locator('dialog[open]')).toHaveCount(0);
            await expect(message).toBeVisible();
        });
    });
}
