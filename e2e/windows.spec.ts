/** Phase 6.1: every window behaves the same, because all of them are the same Dialog or Sheet. */
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { BIBLE_BOOK, expect, heavyUser, openOptions, progressAt, settingsWindow, startWithData, test } from './app';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).first();
/** The window that was opened last. */
const front = (page: Page) => page.locator('dialog[open]').last();

const fromSettings = (...names: RegExp[]) => async (page: Page) => {
    await button(page, /^(Settings|Configuración)$/).click();
    for (const name of names) await settingsWindow(page).getByRole('button', { name }).first().click();
};
const DATA = /^(Data Management|Gestión de Datos)/;

interface Opened { address: string; open: (page: Page) => Promise<unknown>; staysOpen?: boolean; /** Asks the storage or the internet first, and says so meanwhile. */ looksFirst?: boolean; data?: Record<string, string>; prepare?: (context: BrowserContext) => Promise<unknown> }
const YEAR_READ = { bible_start_date: '2025-11-01', bible_completed_days: JSON.stringify(Array.from({ length: 365 }, (_, index) => index + 1)) };
const DAYS_OPEN = { bible_start_date: '2026-12-12', bible_completed_days: '[1,2,3,4,5,6]', bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}' };
const beginAgain = (page: Page) => button(page, /^(Begin a new journey|Comenzar un nuevo camino)$/).click();

const WINDOWS: Record<string, Opened> = {
    Settings: { address: 'home', open: fromSettings() },
    'text size': { address: 'home', open: fromSettings(/^(Text Size|Tamaño)/) },
    announcement: { address: 'home', open: fromSettings(/^(Mystery Announcement|Anuncio)/) },
    'start dates': { address: 'home', open: fromSettings(/^EDIT/) },
    version: { address: 'home', open: fromSettings(/^(View version|Ver información)/) },
    voices: { address: 'home', open: fromSettings(/^(Voices|Voces)/), staysOpen: true },
    'prayers for offline': { address: 'home', open: fromSettings(/^(Download prayers|Descargar oraciones)/), staysOpen: true, looksFirst: true },
    'the Bible plan': { address: 'home', open: fromSettings(/^(Bible in a Year plan|Plan de la Biblia)/), staysOpen: true },
    'the Bible for offline': { address: 'home', open: fromSettings(/^(Download the whole|Descargar toda)/), staysOpen: true, looksFirst: true },
    import: { address: 'home', open: fromSettings(DATA, /^(Import Data|Importar Datos)/), staysOpen: true },
    'restore points': { address: 'home', open: fromSettings(DATA, /^(Restore points|Puntos de)/), staysOpen: true, looksFirst: true },
    'past journeys': { address: 'home', open: fromSettings(DATA, /^(Past journeys|Recorridos)/), staysOpen: true },
    'Learn More': { address: 'home', open: (page) => button(page, /^(Learn More|Profundizar)$/).click() },
    'Learn More in a prayer': { address: 'prayer', open: (page) => button(page, /^(Learn More|Profundizar)$/).click() },
    'prayer options': { address: 'prayer', open: openOptions },
    intentions: { address: 'prayer', open: async (page) => { await openOptions(page); await button(page, /^(Your intentions|Tus intenciones)/).click(); } },
    'silence for meditation': { address: 'home', open: fromSettings(/^(Silence for|Silencio para)/) },
    'skipping prayers': { address: 'prayer', open: (page) => page.locator('.bead-decade').nth(3).click() },
    'a question': { address: 'mysteries', open: (page) => button(page, /^(Clear All Progress|Borrar Todo el Progreso)$/).click() },
    'a day': { address: 'progress', open: (page) => page.getByRole('button', { name: /^20 (December|Diciembre),/ }).click() },
    'Today in the Church': { address: 'prayer-selection', open: (page) => page.locator('.liturgical-open').click() },
    'a month of the Church': { address: 'prayer-selection', looksFirst: true /* the day is there first */, open: async (page) => { await page.locator('.liturgical-open').click(); await button(page, /^(Month|Mes)$/).click(); } },
    'the AI chat': { address: 'prayer-selection', open: (page) => button(page, /^(Ask AI Companion|Preguntar al Compañero IA)$/).click() },
    'AI topics': { address: 'daily-readings', looksFirst: true, open: (page) => button(page, /^(Ask AI Companion|Preguntar al Compañero IA)$/).click() },
    'Sacred progress': { address: 'sacred-prayers', open: (page) => button(page, /^(Progress|Progreso)$/).click() },
    'Bible progress': { address: 'bible-in-year', open: (page) => button(page, /^(View Progress|Ver progreso)$/).click() },
    'Bible, catch up': { address: 'bible-in-year', data: DAYS_OPEN, open: (page) => button(page, /^(Catch up|Ponerse al día)$/).click() },
    'a Bible chapter': { address: 'bible-in-year', open: (page) => page.locator('.bible-chapter').first().click() },
    'a new Bible journey, on Home': { address: 'prayer-selection', data: YEAR_READ, open: beginAgain },
    'a new Bible journey, in the Bible': { address: 'bible-in-year', data: YEAR_READ, open: beginAgain },
    'a Bible day marked by hand': {
        address: 'bible-in-year',
        prepare: (context) => context.route(BIBLE_BOOK, (route) => route.abort()),
        open: (page) => button(page, /^(Mark as Complete|Marcar como Completado)$/).click(),
    },
};

interface Frame { window: string | null; top: number; frameScrolled: number; bodyScrolled: number; pageTop: number; pageWidth: number; words: string }
/** From now on, notes in every frame where the window in front is, and whether anything else moves. */
const writeDownEachFrame = (page: Page) => page.evaluate(() => {
    const frames: Frame[] = [];
    Object.assign(window, { frames_: frames });
    const note = () => {
        const all = document.querySelectorAll('dialog[open]');
        const shown = all[all.length - 1];
        const panel = shown?.querySelector('.ui-window-panel');
        const body = shown?.querySelector<HTMLElement>('.ui-window-body');
        const behind = document.querySelector('.app-container')?.getBoundingClientRect();
        if (panel && body && behind) frames.push({
            window: shown.getAttribute('aria-labelledby'), top: panel.getBoundingClientRect().top, frameScrolled: shown.scrollTop + panel.scrollTop, bodyScrolled: body.scrollTop,
            pageTop: behind.top, pageWidth: behind.width, words: body.innerText,
        });
        requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
});

const start = async (page: Page, { address, open, data: needed, prepare }: Opened, data: Record<string, string> = {}, reducedMotion: 'reduce' | 'no-preference' = 'reduce') => {
    await startWithData(page.context(), {
        ...heavyUser, ...progressAt(12), ...needed, ...data,
        rosary_prayer_progress_sacred_prayers: JSON.stringify({ mysteryType: 'sacred_prayers', currentStepIndex: 3, date: '2026-12-23', language: 'en' }),
    });
    await prepare?.(page.context());
    await page.emulateMedia({ reducedMotion });
    await page.goto(`/#/${address}`);
    await expect(page.locator('.loading-screen')).toHaveCount(0);
    if (reducedMotion === 'no-preference') await writeDownEachFrame(page);
    await open(page);
    await expect(front(page)).toBeVisible();
};
const inLanguage = (language: string, more = {}) => ({ rosary_settings: JSON.stringify({ ...JSON.parse(heavyUser.rosary_settings), language, ...more }) });
const hasFocus = (window: Locator) => window.evaluate((element) => element.contains(document.activeElement));

for (const [name, opened] of Object.entries(WINDOWS)) {
    test(`${name}: opens in one calm movement`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        await start(page, opened, {}, 'no-preference');
        await page.waitForTimeout(600);
        const all = await page.evaluate(() => (window as unknown as { frames_: Frame[] }).frames_);
        const frames = all.filter((frame) => frame.window === all[all.length - 1].window);
        expect(frames.length).toBeGreaterThan(5);
        const [first] = frames;
        for (const [index, frame] of frames.entries()) {
            expect(frame.frameScrolled, 'the browser does not scroll the window itself').toBe(0);
            expect(frame.bodyScrolled, 'it opens at the top').toBe(0);
            expect(frame.top, 'it only goes up, never down again').toBeLessThanOrEqual((frames[index - 1] ?? frame).top + 0.5);
            expect([frame.pageTop, frame.pageWidth], 'the page behind stands still').toEqual([first.pageTop, first.pageWidth]);
            if (!opened.looksFirst) expect(frame.words, 'nothing is added after it has opened').toBe(first.words);
        }
    });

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
        test.skip(['Settings', 'a Bible chapter'].includes(name), 'it covers the whole screen');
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

test('every typeface is there before a window needs it', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => [...new Set([...document.fonts].filter(({ status }) => status === 'loaded')
        .map(({ family, weight, style }) => `${family.replaceAll('"', '')} ${weight}${style === 'italic' ? ' italic' : ''}`))].sort())).toEqual([
        'Cinzel 400', 'Cinzel 600', 'Cinzel 700', 'Crimson Text 400', 'Crimson Text 400 italic', 'Crimson Text 600', 'Manrope 400', 'Manrope 500', 'Manrope 600',
    ]);
});
