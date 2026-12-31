/** Phase 4.4, T4.4.2: a text that could not be loaded is never read aloud, and never counts as read. */
import type { BrowserContext, Page, Route } from '@playwright/test';
import { BIBLE_BOOK, TODAY, bibleChapters, bibleDay, expect, heavyUser, inventBible, listenToBible, startWithData, stored, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const FAILURES: Record<string, (route: Route) => unknown> = {
    'no connection': (route) => route.abort(),
    'an error': (route) => route.fulfill({ status: 500, json: { error: 'x' }, headers: CORS }),
    'an empty answer': (route) => route.fulfill({ json: { text: '' }, headers: CORS }),
    'the start page of the app': (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Invented</title>', headers: CORS }),
};
const UNREAL = /unavailable|\[|error|loading|undefined|null/i;

const WORDS = {
    en: { failed: /could not be loaded/, again: 'Try again', playAll: 'Play All', mark: 'Mark as Complete', done: 'Completed', yes: 'Yes, mark it', no: 'Not yet', blessing: /May God bless you/, bible: 'BIBLE', readings: 'READINGS',
        playBible: 'Play Bible Reading', partly: /Some of the text could not be loaded/, nothingLeft: /You have read everything that could be loaded/, play: 'Play' },
    es: { failed: /no se pud(o|ieron) cargar/i, again: 'Intentar de nuevo', playAll: 'Reproducir todo', mark: 'Marcar como Completado', done: 'Completado', yes: 'Sí, marcarlo', no: 'Todavía no', blessing: /Dios te bendiga/, bible: 'BIBLIA', readings: 'LECTURAS',
        playBible: 'Escuchar la lectura de la Biblia', partly: /Una parte del texto no se pudo cargar/, nothingLeft: /Ya leíste todo lo que se pudo cargar/, play: 'Reproducir' },
};
type Language = keyof typeof WORDS;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Day 1 of the plan: Genesis 1-2 and Psalm 19. */
const start = (context: BrowserContext, language: Language, more: Record<string, string> = {}) => startWithData(context, {
    ...heavyUser, rosary_settings: JSON.stringify({ language }), bible_start_date: TODAY,
    bible_completed_days: '[]', bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}', ...more,
});
/** Some books answer in their own way. */
const bibleAnswers = async (context: BrowserContext, answers: Record<string, (route: Route) => unknown>) => {
    await inventBible(context, { 'GEN 1': ['Invented one.'], 'GEN 2': ['Invented two.'], 'PSA 19': ['Invented psalm.'] });
    await context.route(BIBLE_BOOK, (route) => (answers[BIBLE_BOOK.exec(route.request().url())![1]] ?? ((other: Route) => other.fallback()))(route));
};

/** Notes everything that is said, while the voice goes on as before. */
const listen = (page: Page) => page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = (utterance) => {
        const said = utterance.text.replace(/[\u200B\u200C]/g, '').trim();
        if (said) heard.push(said);
        speak(utterance);
    };
});
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: string[] }).heard.join(' | '));
const readingData = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => /^bible_|^dailyReadings_/.test(key)).sort()));
const card = (page: Page, name: string) => page.locator('button.prayer-card', { hasText: name });

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];

        for (const [failure, reply] of Object.entries(FAILURES)) {
            test(`the Bible with ${failure}: nothing is said, and nothing is saved`, async ({ page, context }) => {
                await start(context, language);
                await bibleAnswers(context, { GEN: reply, PSA: reply });
                await page.goto('/#/bible-in-year');
                await listen(page);
                await expect(page.getByText(t.failed)).toHaveCount(2);
                await expect(button(page, t.again)).toHaveCount(2);
                await expect(listenToBible(page)).toBeDisabled();
                await expect(page.locator('.bible-reading').getByRole('button')).toHaveCount(2);
                expect(await page.locator('.bible-container').innerText()).not.toMatch(/unavailable|\[|undefined/i);
                await page.clock.runFor(5000);
                expect(await heard(page)).toBe('');
                expect(await stored(page, 'bible_completed_days')).toEqual([]);
                expect(await stored(page, 'bible_completed_chapters')).toEqual({});
            });
        }

        test('the Bible when the server never answers: after 20 seconds it says so', async ({ page, context }) => {
            await start(context, language);
            await context.route(BIBLE_BOOK, () => {});
            await page.goto('/#/bible-in-year');
            await listen(page);
            await expect(page.locator('.ui-skeleton')).toBeVisible();
            await expect(listenToBible(page)).toBeDisabled();
            await page.clock.runFor(21_000);
            await expect(page.getByText(t.failed)).toHaveCount(2);
            expect(await heard(page)).toBe('');
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
        });

        test('the Bible with one reading missing: the other works, the day stays open, and Try again completes it', async ({ page, context }) => {
            await start(context, language);
            let isBack = false;
            await bibleAnswers(context, { PSA: (route) => (isBack ? route.fallback() : route.abort()) });
            await page.goto('/#/bible-in-year');
            await listen(page);
            await expect(page.getByText(t.failed)).toHaveCount(1);
            await listenToBible(page).click();
            await expect.poll(() => heard(page)).toContain('Invented two.');
            await expect(listenToBible(page), 'it has ended').toHaveText(/^(Go on|Seguir)$/);
            await expect(page.locator('.bible-bar')).toHaveCount(0);
            expect(await heard(page)).not.toMatch(UNREAL);
            expect(await heard(page), 'the reading of the day is not complete').not.toMatch(t.blessing);
            expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: language === 'es' ? ['Génesis 1', 'Génesis 2'] : ['Genesis 1', 'Genesis 2'] });
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
            await expect(page.locator('.bible-day-percent')).toHaveText(/^99%/);

            isBack = true;
            await button(page, t.again).click();
            await expect(page.getByText(t.failed)).toHaveCount(0);
            expect(await stored(page, 'bible_completed_days'), 'loaded is not read').toEqual([]);
            await listenToBible(page).click();
            await expect.poll(() => stored(page, 'bible_completed_days')).toEqual([1]);
            await expect.poll(() => heard(page)).toMatch(t.blessing);
        });

        test('the Bible, marked by hand: asks when something is missing, and only then', async ({ page, context }) => {
            await start(context, language);
            await bibleAnswers(context, { PSA: FAILURES['an error'] });
            await page.goto('/#/bible-in-year');
            await expect(page.getByText(t.failed)).toHaveCount(1);
            const before = await readingData(page);
            await button(page, t.mark).click();
            await button(page, t.no).click();
            await expect(page.getByRole('dialog')).toHaveCount(0);
            expect(await readingData(page)).toBe(before);
            await button(page, t.mark).click();
            await button(page, t.yes).click();
            await expect(page.locator('.bible-day-done')).toHaveText(t.done);
            expect(await stored(page, 'bible_completed_days')).toEqual([1]);

            await page.evaluate(() => localStorage.setItem('bible_completed_days', '[]'));
            await bibleAnswers(context, { PSA: (route) => route.fallback() });
            await page.reload();
            await expect(page.locator('.bible-reading')).toHaveCount(2);
            await button(page, t.mark).click();
            await expect(page.locator('.bible-day-done')).toHaveText(t.done);
            expect(await stored(page, 'bible_completed_days')).toEqual([1]);
        });

        test('the quick play of the Bible with one reading missing: says so, reads the other, and the day stays open', async ({ page, context }) => {
            await start(context, language);
            await bibleAnswers(context, { PSA: FAILURES['the start page of the app'] });
            await page.goto('/');
            await listen(page);
            await button(page, t.playBible).click();
            await expect(page.getByText(t.partly)).toBeVisible();
            await expect.poll(() => heard(page)).toContain('Invented two.');
            await expect(button(page, t.playBible)).toBeVisible();
            expect(await heard(page)).not.toMatch(UNREAL);
            expect(await heard(page)).not.toMatch(t.blessing);
            expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: language === 'es' ? ['Génesis 1', 'Génesis 2'] : ['Genesis 1', 'Genesis 2'] });
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
            await expect(card(page, t.bible)).toContainText('99%');

            const before = await heard(page);
            await button(page, t.playBible).click();
            await expect(page.getByText(t.nothingLeft)).toBeVisible();
            expect(await heard(page)).toBe(before);
        });

        for (const [failure, reply] of [['no connection', FAILURES['no connection']], ['an error', FAILURES['an error']],
            ['an empty list', (route: Route) => route.fulfill({ json: { title: 'Test day', readings: [] }, headers: CORS })]] as const) {
            test(`Daily Readings with ${failure}: nothing is said or saved, and Try again brings them`, async ({ page, context }) => {
                await start(context, language);
                let isBack = false;
                await context.route(/\/api\/readings/, (route) => (isBack ? route.fallback() : reply(route)));
                await page.goto('/#/daily-readings');
                const before = await readingData(page);
                await listen(page);
                await expect(page.getByText(t.failed)).toHaveCount(1);
                await expect(button(page, t.playAll)).toBeDisabled();
                await page.clock.runFor(5000);
                expect(await heard(page)).toBe('');
                expect(await readingData(page)).toBe(before);

                isBack = true;
                await button(page, t.again).click();
                await expect(page.getByText(t.failed)).toHaveCount(0);
                await expect(page.locator('.reading-section-sacred')).toHaveCount(1);
                await expect(button(page, t.playAll)).toBeEnabled();
            });
        }

        test('Daily Readings with an empty reading: it is not read, and the others are', async ({ page, context }) => {
            await start(context, language);
            await context.route(/\/api\/readings/, (route) => route.fulfill({ json: { title: 'Test day', readings: [
                { title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }, { title: 'Gospel', citation: 'Test 2:2', text: ' ' },
            ] }, headers: CORS }));
            await page.goto('/#/daily-readings');
            await listen(page);
            await expect(page.getByText(t.failed)).toHaveCount(1);
            await button(page, t.playAll).click();
            await expect.poll(() => heard(page)).toContain('Invented reading.');
            await expect(button(page, language === 'es' ? 'Repetir todo' : 'Replay All')).toBeVisible();
            expect(await heard(page)).not.toContain('Gospel');
            expect(await heard(page)).not.toMatch(t.blessing);
            expect(await stored(page, `dailyReadings_completed_${TODAY}`)).toEqual(['usccb-0']);
            expect(await stored(page, 'dailyReadings_history')).not.toContain(TODAY);

            await button(page, language === 'es' ? 'Marcar todo como completado' : 'Mark all as complete').click();
            await button(page, t.no).click();
            expect(await stored(page, `dailyReadings_completed_${TODAY}`)).toEqual(['usccb-0']);
            await button(page, language === 'es' ? 'Marcar todo como completado' : 'Mark all as complete').click();
            await button(page, t.yes).click();
            expect(await stored(page, `dailyReadings_completed_${TODAY}`)).toEqual(['usccb-0', 'usccb-1']);
            expect(await stored(page, 'dailyReadings_history')).toContain(TODAY);
        });

        for (const [failure, reply] of Object.entries(FAILURES)) {
            test(`both quick plays with ${failure}: nothing is said, and nothing is saved`, async ({ page, context }) => {
                await start(context, language);
                for (const texts of [BIBLE_BOOK, /\/api\/readings/]) await context.route(texts, (route) => reply(route));
                await page.goto('/');
                const before = await readingData(page);
                await listen(page);
                for (const name of [t.playBible, language === 'es' ? 'Escuchar las Lecturas Diarias' : 'Play All Daily Readings']) {
                    await button(page, name).click();
                    await expect(page.getByText(/could not be loaded|no se pudo cargar/i).last()).toBeVisible();
                    await expect(button(page, name)).toBeEnabled();
                    await page.clock.runFor(6000);
                }
                expect(await heard(page)).toBe('');
                expect(await readingData(page)).toBe(before);
            });
        }
    });
}

test('the Bible: a book that comes late is not shown on another day', async ({ page, context }) => {
    // Day 322 is Acts 1, day 320 is Luke 20 to 22
    await start(context, 'en', { bible_start_date: '2026-02-05', bible_completed_days: JSON.stringify(Array.from({ length: 321 }, (_, index) => index + 1)) });
    const late: Route[] = [];
    await context.route(BIBLE_BOOK, (route) => (route.request().url().includes('ACT') ? late.push(route) : route.fallback()));
    await page.goto('/#/bible-in-year');
    await expect(bibleDay(page)).toHaveText(/Day 322$/);
    await expect.poll(() => late.length).toBe(1);
    await button(page, 'View Progress').click();
    await page.getByRole('dialog').getByText('21', { exact: true }).click();
    await expect(bibleDay(page)).toHaveText(/Day 320$/);
    await expect.poll(async () => (await bibleChapters(page))[0]).toBe('Luke 20');
    const before = await page.locator('.bible-readings').innerText();
    await late[0].fallback();
    await page.waitForTimeout(500);
    expect(await page.locator('.bible-readings').innerText()).toBe(before);
    expect(before).not.toContain('Acts');
});
