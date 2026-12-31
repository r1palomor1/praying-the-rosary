/** T4.4.4: the Bible page with its reader, its audio bar, the calendar and "Catch up". */
import type { BrowserContext, Page } from '@playwright/test';
import { bibleChapter, bibleDay, bibleReader, daysAgo, expect, heavyUser, inventBible, listenToBible, startWithData, stored, takeOverSpeech, test } from './app';

const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);

const WORDS = {
    en: {
        waiting: '5 days are waiting for you.', catchUp: 'Catch up', missed: /^Read the missed days first/, today: /^Go on with today/, move: /^Move my plan/, undo: 'Undo',
        progress: 'View Progress', year: 'My year', day: 'Day', amen: 'Amen', mark: 'Mark as Complete', before: 'The day before', after: 'The day after', bible: 'BIBLE',
        genesis: ['Genesis 1', 'Genesis 2'], psalm: 'Psalms 19', readOn: 'Read, on to Genesis 2', readLast: 'Read, on to Psalms 19', read: 'Mark as Read',
        toVoice: /^To the words being read/, pause: 'Pause', on: 'Go on', close: 'Stop and close', follow: 'Back to the words being read', back: 'Back to day 7',
        numbers: ['6', 'Days read', '5', 'Days waiting', '354', 'Days to come'], cardMissed: 'Go on with day 7 • 5 days to read', cardToday: 'Day 12 of 365',
    },
    es: {
        waiting: '5 días te están esperando.', catchUp: 'Ponerse al día', missed: /^Leer primero los días pendientes/, today: /^Seguir con el día de hoy/, move: /^Mover mi plan/, undo: 'Deshacer',
        progress: 'Ver progreso', year: 'Mi año', day: 'Día', amen: 'Amén', mark: 'Marcar como Completado', before: 'El día anterior', after: 'El día siguiente', bible: 'BIBLIA',
        genesis: ['Génesis 1', 'Génesis 2'], psalm: 'Salmos 19', readOn: 'Leído, seguir con Génesis 2', readLast: 'Leído, seguir con Salmos 19', read: 'Marcar como leído',
        toVoice: /^Ir a lo que se está leyendo/, pause: 'Pausar', on: 'Seguir', close: 'Detener y cerrar', follow: 'Volver a lo que se está leyendo', back: 'Volver al día 7',
        numbers: ['6', 'Días leídos', '5', 'Días pendientes', '354', 'Días por venir'], cardMissed: 'Continuar con el día 7 • 5 días por leer', cardToday: 'Día 12 de 365',
    },
};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const bar = (page: Page) => page.locator('.bible-bar').last();

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        const start = (context: BrowserContext, started: number, completed: number[], more: Record<string, string> = {}) =>
            startWithData(context, {
                ...heavyUser, rosary_settings: JSON.stringify({ language }),
                bible_start_date: daysAgo(started), bible_completed_days: JSON.stringify(completed), bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}', ...more,
            });
        const isDay = (page: Page, day: number) => expect(bibleDay(page)).toHaveText(new RegExp(`${t.day} ${day}$`));
        const saved = (page: Page) => page.evaluate(() => ['bible_start_date', 'bible_completed_days', 'bible_catch_up'].map((key) => localStorage.getItem(key)));

        test.describe('Catch up: day 12 of the plan, and only six days were read', () => {
            test.beforeEach(async ({ page, context }) => {
                await start(context, 11, upTo(6));
                await page.goto('/#/bible-in-year');
                await isDay(page, 7);
            });

            test('it is said gently, and closing it changes nothing', async ({ page }) => {
                await expect(page.getByText(t.waiting)).toBeVisible();
                expect(await page.locator('.bible-screen-wrapper').innerText()).not.toMatch(/missed|late|behind|atrasad|perdid/i);
                const before = await saved(page);
                await button(page, t.catchUp).click();
                await expect(page.getByRole('dialog', { name: t.catchUp }).locator('.catch-up-choice')).toHaveCount(3);
                await page.keyboard.press('Escape');
                await expect(page.getByRole('dialog')).toHaveCount(0);
                expect(await saved(page)).toEqual(before);
                await isDay(page, 7);
            });

            test('Go on with today: the open days stay in the calendar, Home knows it, and Undo brings all back', async ({ page }) => {
                const before = await saved(page);
                await button(page, t.catchUp).click();
                await button(page, t.today).click();
                await isDay(page, 12);
                await expect(page.getByText(t.waiting)).toHaveCount(0);
                expect(await stored(page, 'bible_completed_days')).toEqual(upTo(6));
                await button(page, t.progress).click();
                await expect(page.locator('.bible-calendar-day.is-open')).toHaveCount(5);
                await page.keyboard.press('Escape');

                await button(page, t.undo).click();
                await isDay(page, 7);
                expect(await saved(page)).toEqual(before);

                await button(page, t.catchUp).click();
                await button(page, t.today).click();
                await isDay(page, 12);
                await page.reload();
                await isDay(page, 12);
                await page.goto('/#/prayer-selection');
                await expect(page.locator('button.prayer-card', { hasText: t.bible })).toContainText(t.cardToday);

                // From the calendar the open days can still come first
                await page.goto('/#/bible-in-year');
                await button(page, t.progress).click();
                await button(page, t.catchUp).click();
                await button(page, t.missed).click();
                await isDay(page, 7);
                await expect(page.getByText(t.waiting)).toBeVisible();
            });

            test('Move my plan: today is the first open day, what was read stays read, and Undo brings all back', async ({ page }) => {
                const before = await saved(page);
                await button(page, t.catchUp).click();
                await button(page, t.move).click();
                await isDay(page, 7);
                await expect(page.getByText(t.waiting)).toHaveCount(0);
                await expect(page.locator('.bible-day-date')).toContainText('23');
                expect(await stored(page, 'bible_completed_days')).toEqual(upTo(6));
                expect((await saved(page))[0]).toBe(daysAgo(6));
                await button(page, t.undo).click();
                expect(await saved(page)).toEqual(before);
                await expect(page.getByText(t.waiting)).toBeVisible();
            });

            test('the calendar: real buttons in one language, large enough, and one tap opens a day', async ({ page }) => {
                await button(page, t.progress).click();
                const year = page.getByRole('dialog', { name: t.year });
                expect((await year.locator('.bible-calendar-numbers').innerText()).split(/\s*\n\s*/).filter(Boolean)).toEqual(t.numbers);
                if (language === 'es') expect(await year.innerText()).not.toMatch(/\bDay|December/);
                for (const box of await year.locator('.bible-calendar-day').evaluateAll((days) => days.map((day) => [day.tagName, day.getBoundingClientRect().height] as const))) {
                    expect(box[0]).toBe('BUTTON');
                    expect(box[1]).toBeGreaterThanOrEqual(44);
                }
                await year.locator('.bible-calendar-day', { hasText: '20' }).first().click();
                await expect(page.getByRole('dialog')).toHaveCount(0);
                await isDay(page, 9);
                await button(page, t.after).click();
                await isDay(page, 10);
                await button(page, t.before).click();
                await isDay(page, 9);
                await button(page, t.back).click();
                await isDay(page, 7);
            });

            test('after a day: Amen, and one button to the next open day', async ({ page }) => {
                await button(page, t.mark).click();
                await expect(page.getByText(t.amen, { exact: true })).toBeVisible();
                expect(await stored(page, 'bible_completed_days')).toEqual(upTo(7));
                await page.locator('.bible-day-end').getByRole('button', { name: /8$/ }).click();
                await isDay(page, 8);
            });
        });

        test.describe('the reader and the audio bar', () => {
            const open = async (page: Page, context: BrowserContext) => {
                await start(context, 0, []);
                const long = (name: string) => Array.from({ length: 14 }, (_, index) => `Invented ${name} ${index + 1}. ${'Some more words of it. '.repeat(12)}`);
                await inventBible(context, { 'GEN 1': long('one'), 'GEN 2': long('two'), 'PSA 19': ['Invented psalm.'] });
                await page.goto('/#/bible-in-year');
                await expect(listenToBible(page)).toBeEnabled();
            };
            const isOpen = (page: Page, title: string) => expect(bibleReader(page).getByRole('heading', { name: title, exact: true })).toBeVisible();

            test('one chapter after the other, with one button at the end', async ({ page, context }) => {
                await open(page, context);
                await bibleChapter(page, t.genesis[0]).click();
                await isOpen(page, t.genesis[0]);
                expect(await stored(page, 'bible_completed_chapters'), 'opened is not read').toEqual({});
                await button(page, t.readOn).click();
                await isOpen(page, t.genesis[1]);
                expect(await bibleReader(page).locator('.ui-window-body').evaluate((body) => body.scrollTop), 'a new chapter begins at the top').toBe(0);
                await button(page, t.readLast).click();
                await isOpen(page, t.psalm);
                expect(await stored(page, 'bible_completed_days')).toEqual([]);
                await button(page, t.read).click();
                await expect(page.getByRole('dialog')).toHaveCount(0);
                expect(await stored(page, 'bible_completed_days')).toEqual([1]);
                await expect(page.getByText(t.amen, { exact: true })).toBeVisible();
            });

            test('what is said is lit, the page goes along until someone scrolls, and Back closes only the reader', async ({ page, context }) => {
                await open(page, context);
                const voice = await takeOverSpeech(page);
                await listenToBible(page).click();
                await voice.finishUntil(/Invented one 2\./);
                await expect(bar(page)).toContainText(t.genesis[0]);
                await bar(page).getByRole('button', { name: t.toVoice }).click();
                await isOpen(page, t.genesis[0]);
                const lit = bibleReader(page).locator('.is-said').first();
                await expect(lit).toContainText('Invented one 2.');

                await voice.finishUntil(/Invented one 9\./);
                await expect(lit).toContainText('Invented one 9.');
                await expect(lit).toBeInViewport();
                await page.mouse.move(187, 400);
                await page.mouse.wheel(0, 3000);
                await expect(button(page, t.follow)).toBeVisible();
                await voice.finishUntil(/Invented one 11\./);
                await expect(lit).toContainText('Invented one 11.');
                await expect(lit, 'it does not pull the reader away').not.toBeInViewport();
                await button(page, t.follow).click();
                await expect(lit).toBeInViewport();
                await expect(button(page, t.follow)).toHaveCount(0);

                await voice.finishUntil(/Invented two 1\./);
                await isOpen(page, t.genesis[1]);
                await page.goBack();
                await expect(bibleReader(page)).toHaveCount(0);
                await expect(page).toHaveURL(/bible-in-year/);
                expect(await voice.now(), 'the voice goes on').toMatch(/Invented two/);
            });

            test('the bar: pause, go on at the same words, the way back from another day, and close', async ({ page, context }) => {
                await open(page, context);
                const voice = await takeOverSpeech(page);
                await listenToBible(page).click();
                await voice.finishUntil(/Invented one 3\./);
                await bar(page).getByRole('button', { name: t.pause, exact: true }).click();
                expect(await voice.now()).toBeNull();
                await button(page, t.after).click();
                await isDay(page, 2);
                await bar(page).getByRole('button', { name: t.on, exact: true }).click();
                await expect.poll(() => voice.now()).toMatch(/Invented one 3\./);
                await bar(page).getByRole('button', { name: t.toVoice }).click();
                await isOpen(page, t.genesis[0]);
                await page.keyboard.press('Escape');
                await isDay(page, 1);
                await button(page, t.close).click();
                await expect(page.locator('.bible-bar')).toHaveCount(0);
                expect(await voice.now()).toBeNull();
                expect(await stored(page, 'bible_completed_chapters')).toEqual({});
            });

            test('the voice of the phone pauses when the phone is locked', async ({ page, context }) => {
                await open(page, context);
                const voice = await takeOverSpeech(page);
                await listenToBible(page).click();
                await voice.finishUntil(/Invented one 3\./);
                await page.evaluate(() => {
                    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                    document.dispatchEvent(new Event('visibilitychange'));
                });
                expect(await voice.now()).toBeNull();
                await expect(bar(page).getByRole('button', { name: t.on, exact: true })).toBeVisible();
            });
        });
    });
}
