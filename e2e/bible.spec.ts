/** Phase 4.4: which day of the Bible plan is shown, and what happens after the last one. */
import type { BrowserContext, Page } from '@playwright/test';
import { TODAY, expect, heavyUser, startWithData, stored, takeOverSpeech, test } from './app';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const daysAgo = (days: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

const WORDS = {
    en: { bible: 'BIBLE', year: '365 Days of Grace', again: 'Begin a new journey', keep: 'Keep reading', yes: 'Yes, begin', no: 'Keep my progress', back: 'Back', day: 'Day' },
    es: { bible: 'BIBLIA', year: '365 Días de Gracia', again: 'Comenzar un nuevo camino', keep: 'Seguir leyendo', yes: 'Sí, comenzar', no: 'Mantener mi progreso', back: 'Volver', day: 'Día' },
};
type Language = keyof typeof WORDS;

/** The Bible as it was read by someone who started so many days ago. */
const startBible = (context: BrowserContext, started: number, completed: number[], language: Language = 'en') =>
    startWithData(context, {
        ...heavyUser,
        rosary_settings: JSON.stringify({ language }),
        bible_start_date: daysAgo(started),
        bible_completed_days: JSON.stringify(completed),
        bible_completed_chapters: '{}',
        bible_chapter_chunk_progress: '{}',
    });
const bibleCard = (page: Page, language: Language = 'en') => page.locator('button.prayer-card', { hasText: WORDS[language].bible });
const bibleData = (page: Page) =>
    page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.startsWith('bible_')).sort()));

test.describe('T4.4.1: the day of the plan', () => {
    const cases: [name: string, started: number, completed: number[], day: number, card: string][] = [
        ['200 days read, started long ago', 417, upTo(200), 201, 'Resume Day 201 ( 165 days missed )'],
        ['nothing read, started 800 days ago', 800, [], 1, 'Resume Day 1 ( 365 days missed )'],
        ['only the last day is missing, a year and a day later', 366, upTo(364), 365, 'Resume Day 365 ( 1 day missed )'],
        ['the last day is today', 364, upTo(364), 365, 'Day 365 of 365'],
        ['a start in the future', -10, [], 1, 'Day 1 of 365'],
    ];
    for (const [name, started, completed, day, card] of cases) {
        test(name, async ({ page, context }) => {
            await startBible(context, started, completed);
            await page.goto('/');
            await expect(bibleCard(page)).toContainText(card);
            await expect(button(page, WORDS.en.keep)).toHaveCount(0);
            await bibleCard(page).click();
            await expect(page.locator('.date-text')).toHaveText(new RegExp(`Day ${day}$`));
            await expect(page.locator('.reading-section-sacred').first()).toBeVisible();
            await expect(page.getByRole('heading', { name: WORDS.en.year })).toHaveCount(0);
        });
    }
});

for (const language of ['en', 'es'] as const) {
    test.describe(`T4.4.1: all 365 days read, ${language}`, () => {
        const t = WORDS[language];

        for (const started of [100, 364, 365, 370, 800]) {
            test(`started ${started} days ago: Home and the Bible celebrate`, async ({ page, context }) => {
                await startBible(context, started, upTo(365), language);
                await page.goto('/');
                await expect(page.locator('button.prayer-card')).toHaveCount(5);
                await expect(page.getByRole('heading', { name: t.year })).toBeVisible();
                await expect(bibleCard(page, language)).not.toContainText(/\d{3} (of|de) 365/);
                await bibleCard(page, language).click();
                await expect(page.locator('.bible-screen-wrapper').getByRole('heading', { name: t.year })).toBeVisible();
                await expect(page.locator('.date-text')).toHaveText(new RegExp(`${t.day} 365$`));
            });
        }

        test('Keep reading opens the last day, and nothing changes', async ({ page, context }) => {
            await startBible(context, 417, upTo(365), language);
            await page.goto('/');
            const before = await bibleData(page);
            await button(page, t.keep).click();
            await expect(page.locator('.date-text')).toHaveText(new RegExp(`${t.day} 365$`));
            await expect(page.locator('.reading-section-sacred').first()).toBeVisible();
            await expect(page.getByRole('heading', { name: t.year }), 'it was read already').toHaveCount(0);

            await button(page, t.back).click();
            await bibleCard(page, language).click();
            await expect(page.getByRole('heading', { name: t.year })).toBeVisible();
            await button(page, t.keep).click();
            await expect(page.getByRole('heading', { name: t.year })).toHaveCount(0);
            await expect(page.locator('.date-text')).toHaveText(new RegExp(`${t.day} 365$`));
            expect(await bibleData(page)).toBe(before);
        });

        for (const place of ['Home', 'the Bible'] as const) {
            test(`Begin a new journey, from ${place}: asks first, and keeps everything that was read`, async ({ page, context }) => {
                await startBible(context, 417, upTo(365), language);
                await page.goto('/');
                if (place === 'the Bible') await bibleCard(page, language).click();
                const before = await bibleData(page);
                await button(page, t.again).click();
                await page.getByRole('dialog').getByRole('button', { name: t.no }).click();
                expect(await bibleData(page)).toBe(before);

                await button(page, t.again).click();
                await page.getByRole('dialog').getByRole('button', { name: t.yes }).click();
                await expect(page.getByRole('heading', { name: t.year })).toHaveCount(0);
                if (place === 'Home') await expect(bibleCard(page, language)).toContainText(language === 'es' ? 'Día 1 de 365' : 'Day 1 of 365');
                else await expect(page.locator('.date-text')).toHaveText(new RegExp(`${t.day} 1$`));

                expect(await page.evaluate(() => localStorage.getItem('bible_start_date'))).toBe(TODAY);
                expect(await stored(page, 'bible_completed_days')).toBeNull();
                expect(await stored(page, 'bible_backup_days'), 'the year that was read is in the safety copy').toEqual(upTo(365));
                expect((await stored(page, 'bible_completion_history')).at(-1)).toEqual({ start_date: daysAgo(417), completion_date: TODAY });
            });
        }
    });
}

test.describe('T4.4.3: a chapter counts when its last part has finished', () => {
    const TWO = '### Genesis Chapter 1\n\n[1] Invented one.\n\n[2] Invented two.';
    const open = async (page: Page, context: BrowserContext) => {
        await startBible(context, 0, []);
        await context.route(/\/api\/bible/, (route) => route.fulfill({
            json: { text: route.request().url().includes('Genesis') ? TWO : '### Psalms 19\n\n[1] Invented psalm.' }, headers: { 'access-control-allow-origin': '*' },
        }));
        await page.goto('/#/bible-in-year');
        await expect(button(page, 'Play All')).toBeEnabled();
        return takeOverSpeech(page);
    };

    test('not when it begins, and also after the screen was left', async ({ page, context }) => {
        const voice = await open(page, context);
        await button(page, 'Play All').click();
        await voice.finishUntil(/Invented two/);
        expect(await voice.now()).toMatch(/Invented two/);
        expect(await stored(page, 'bible_completed_chapters')).toEqual({});
        await voice.finish();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1'] });

        await voice.finishUntil(/Invented psalm/);
        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(bibleCard(page)).toBeVisible();
        expect(await stored(page, 'bible_completed_days')).toEqual([]);
        await voice.finish();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1', 'Psalms 19'] });
        expect(await stored(page, 'bible_completed_days')).toEqual([1]);
    });

    test('stopped in its last part: that part is read again', async ({ page, context }) => {
        const voice = await open(page, context);
        await button(page, 'Play All').click();
        await voice.finishUntil(/Invented two/);
        await button(page, 'Stop All').click();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({});
        await button(page, 'Play All').click();
        await voice.finishUntil(/Invented/);
        expect(await voice.now()).toMatch(/Invented two/);
    });
});

test('T4.4.3: "Mark as Read" has all its letters in Spanish', async ({ page, context }) => {
    await startBible(context, 0, [], 'es');
    await page.goto('/#/bible-in-year');
    await page.locator('.reading-card-sacred').first().click();
    await expect(page.locator('.mark-read-btn').first()).toHaveText('Marcar como leído');
});
