/** Phase 4.4, T4.4.2: a text that could not be loaded is never read aloud, and never counts as read. */
import type { BrowserContext, Page, Route } from '@playwright/test';
import { TODAY, expect, heavyUser, startWithData, stored, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const text = (value: string) => (route: Route) => route.fulfill({ json: { text: value }, headers: CORS });
const FAILURES: Record<string, (route: Route) => unknown> = {
    'no connection': (route) => route.abort(),
    'an error': (route) => route.fulfill({ status: 500, json: { error: 'x' }, headers: CORS }),
    'an empty answer': text(''),
    'the words "Text unavailable."': text('### Tobit Chapter 1\n\nText unavailable.'),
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
const GENESIS = '### Genesis Chapter 1\n\n[1] Invented one.\n\n### Genesis Chapter 2\n\n[1] Invented two.';
/** Answers for the Bible by the first word of the reading. */
const bibleAnswers = (context: BrowserContext, answers: { Genesis?: (route: Route) => unknown; Psalm?: (route: Route) => unknown }) =>
    context.route(/\/api\/bible/, (route) => {
        const [book] = new URL(route.request().url()).searchParams.get('citation')!.split(' ');
        return (answers[book as 'Genesis' | 'Psalm'] ?? text(book === 'Genesis' ? GENESIS : '### Psalms 19\n\n[1] Invented psalm.'))(route);
    });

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
                await bibleAnswers(context, { Genesis: reply, Psalm: reply });
                await page.goto('/#/bible-in-year');
                await listen(page);
                await expect(page.getByText(t.failed)).toHaveCount(2);
                await expect(button(page, t.again)).toHaveCount(2);
                await expect(button(page, t.playAll)).toBeDisabled();
                await expect(page.locator('.reading-section-sacred').getByRole('button')).toHaveCount(2);
                expect(await page.locator('.bible-container').innerText()).not.toMatch(/unavailable|\[|undefined/i);
                await page.clock.runFor(5000);
                expect(await heard(page)).toBe('');
                expect(await stored(page, 'bible_completed_days')).toEqual([]);
                expect(await stored(page, 'bible_completed_chapters')).toEqual({});
            });
        }

        test('the Bible when the server never answers: after 20 seconds it says so', async ({ page, context }) => {
            await start(context, language);
            await context.route(/\/api\/bible/, () => {});
            await page.goto('/#/bible-in-year');
            await listen(page);
            await expect(page.locator('.loading-container')).toBeVisible();
            await expect(button(page, t.playAll)).toBeDisabled();
            await page.clock.runFor(21_000);
            await expect(page.getByText(t.failed)).toHaveCount(2);
            expect(await heard(page)).toBe('');
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
        });

        test('the Bible with one reading missing: the other works, the day stays open, and Try again completes it', async ({ page, context }) => {
            await start(context, language);
            let isBack = false;
            await bibleAnswers(context, { Psalm: (route) => (isBack ? text('### Psalms 19\n\n[1] Invented psalm.') : FAILURES['no connection'])(route) });
            await page.goto('/#/bible-in-year');
            await listen(page);
            await expect(page.getByText(t.failed)).toHaveCount(1);
            await button(page, t.playAll).click();
            await expect.poll(() => heard(page)).toContain('Invented two.');
            await expect(button(page, t.playAll)).toBeVisible();
            expect(await heard(page)).not.toMatch(UNREAL);
            expect(await heard(page), 'the reading of the day is not complete').not.toMatch(t.blessing);
            expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1', 'Genesis 2'] });
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
            await expect(page.locator('.day-counter-small')).toHaveText('99%');

            isBack = true;
            await button(page, t.again).click();
            await expect(page.getByText(t.failed)).toHaveCount(0);
            expect(await stored(page, 'bible_completed_days'), 'loaded is not read').toEqual([]);
            await button(page, t.playAll).click();
            await expect.poll(() => stored(page, 'bible_completed_days')).toEqual([1]);
            await expect.poll(() => heard(page)).toMatch(t.blessing);
        });

        test('the Bible with one chapter missing: it is not read, the others are', async ({ page, context }) => {
            await start(context, language);
            await bibleAnswers(context, { Genesis: text('### Genesis Chapter 1\n\n[1] Invented one.\n\n### Genesis Chapter 2\n\nText unavailable.') });
            await page.goto('/#/bible-in-year');
            await listen(page);
            await expect(page.locator('.missing-text')).toContainText(language === 'es' ? 'Génesis 2' : 'Genesis 2');
            await button(page, t.playAll).click();
            await expect.poll(() => heard(page)).toContain('Invented psalm.');
            await expect(button(page, t.playAll)).toBeVisible();
            expect(await heard(page)).not.toMatch(UNREAL);
            expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1', 'Psalms 19'] });
            expect(await stored(page, 'bible_completed_days')).toEqual([]);
        });

        test('the Bible, marked by hand: asks when something is missing, and only then', async ({ page, context }) => {
            await start(context, language);
            await bibleAnswers(context, { Psalm: FAILURES['an error'] });
            await page.goto('/#/bible-in-year');
            await expect(page.getByText(t.failed)).toHaveCount(1);
            const before = await readingData(page);
            await button(page, t.mark).click();
            await button(page, t.no).click();
            await expect(page.getByRole('dialog')).toHaveCount(0);
            expect(await readingData(page)).toBe(before);
            await button(page, t.mark).click();
            await button(page, t.yes).click();
            await expect(button(page, t.done)).toBeDisabled();
            expect(await stored(page, 'bible_completed_days')).toEqual([1]);

            await page.evaluate(() => localStorage.setItem('bible_completed_days', '[]'));
            await context.unroute(/\/api\/bible/);
            await bibleAnswers(context, {});
            await page.reload();
            await expect(page.locator('.reading-section-sacred')).toHaveCount(2);
            await button(page, t.mark).click();
            await expect(button(page, t.done)).toBeDisabled();
            expect(await stored(page, 'bible_completed_days')).toEqual([1]);
        });

        test('the quick play of the Bible with one reading missing: says so, reads the other, and the day stays open', async ({ page, context }) => {
            await start(context, language);
            await bibleAnswers(context, { Psalm: FAILURES['the words "Text unavailable."'] });
            await page.goto('/');
            await listen(page);
            await button(page, t.playBible).click();
            await expect(page.getByText(t.partly)).toBeVisible();
            await expect.poll(() => heard(page)).toContain('Invented two.');
            await expect(button(page, t.playBible)).toBeVisible();
            expect(await heard(page)).not.toMatch(UNREAL);
            expect(await heard(page)).not.toMatch(t.blessing);
            expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1', 'Genesis 2'] });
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
                await context.route(/\/api\/(bible|readings)/, (route) => reply(route));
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

test('the Bible: an answer that comes late is not shown on another day', async ({ page, context }) => {
    await start(context, 'en', { bible_start_date: '2026-12-14', bible_completed_days: '[1,2,3,4,5,6,7,8,9]' });
    const late: Route[] = [];
    await context.route(/\/api\/bible/, (route) => {
        const citation = new URL(route.request().url()).searchParams.get('citation')!;
        if (late.length < 3) { late.push(route); return; }
        return text(`### ${citation}\n\nInvented for ${citation}.`)(route);
    });
    await page.goto('/#/bible-in-year');
    await expect(page.locator('.date-text')).toHaveText(/Day 10$/);
    await expect.poll(() => late.length).toBeGreaterThan(1);
    await button(page, 'View Progress').click();
    await page.getByRole('dialog').getByText('15', { exact: true }).click();
    await expect(page.locator('.date-text')).toHaveText(/Day 2$/);
    const shown = page.locator('.reading-section-sacred');
    await expect(shown.first()).toBeVisible();
    const before = await page.locator('.sacred-content').innerText();
    for (const route of late) await text('### Late Chapter 1\n\nThis belongs to another day.')(route);
    await page.waitForTimeout(500);
    expect(await page.locator('.sacred-content').innerText()).toBe(before);
    expect(before).not.toContain('Late');
});
