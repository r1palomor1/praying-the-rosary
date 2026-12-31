/** The plan of Bible in a Year is a choice in Settings. What was read stays read. */
import type { BrowserContext, Page } from '@playwright/test';
import { addDays } from '../src/utils/dates';
import { BIBLE_BOOK, expect, heavyUser, settingsWindow, startWithData, stored, takeOverSpeech, test } from './app';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const WORDS = {
    en: {
        settings: 'Settings', line: /^Bible in a Year plan/, window: 'Bible in a Year plan', first: /^The story of salvation/, gospel: /^A Gospel every day/, name: 'A Gospel every day', label: 'Gospel',
        note: 'This plan is made for a start on Jan 1, 2027. Yours is Dec 1, 2026', playAll: 'Play All', easter: ['Joshua 1', 'Joshua 2', 'Psalms 118', 'John 20:1-18'], quick: 'Play Bible Reading',
    },
    es: {
        settings: 'Configuración', line: /^Plan de la Biblia en un Año/, window: 'Plan de la Biblia en un Año', first: /^La historia de la salvación/, gospel: /^Un Evangelio cada día/, name: 'Un Evangelio cada día', label: 'Evangelio',
        note: 'Este plan está hecho para empezar el 1 ene 2027. Tú empezaste el 1 dic 2026', playAll: 'Reproducir todo', easter: ['Josué 1', 'Josué 2', 'Salmos 118', 'Juan 20:1-18'], quick: 'Escuchar la lectura de la Biblia',
    },
};
type Language = keyof typeof WORDS;

const start = async (context: BrowserContext, today: string, completed: number[], language: Language, more: Record<string, string> = {}) => {
    await context.clock.setSystemTime(`${today}T09:00:00-06:00`);
    await startWithData(context, {
        ...heavyUser, rosary_settings: JSON.stringify({ language }), bible_start_date: '2027-01-01',
        bible_completed_days: JSON.stringify(completed), bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}', ...more,
    });
};
const openPlans = async (page: Page, language: Language) => {
    await button(page, WORDS[language].settings).click();
    await settingsWindow(page).getByRole('button', { name: WORDS[language].line }).click();
    return page.getByRole('dialog', { name: WORDS[language].window });
};
const labels = (page: Page) => page.locator('.chapter-label');
/** Everything the voice says, one phrase after the other. */
const listen = async (page: Page) => {
    await takeOverSpeech(page);
    await page.evaluate(() => {
        const said: string[] = [];
        Object.assign(window, { said_: said });
        window.speechSynthesis.speak = (utterance) => {
            const words = utterance.text.replace(/\u200B/g, '').trim();
            if (words) said.push(words);
            setTimeout(() => { utterance.onstart?.(new Event('start') as SpeechSynthesisEvent); utterance.onend?.(new Event('end') as SpeechSynthesisEvent); }, 1);
        };
    });
    return () => page.evaluate(() => (window as unknown as { said_: string[] }).said_);
};

for (const language of ['en', 'es'] as const) {
    test.describe(`the plan of the Bible, ${language}`, () => {
        const t = WORDS[language];

        test('chosen on day 10: the Gospel is there at once, and back again', async ({ page, context }) => {
            await start(context, '2027-01-10', upTo(9), language);
            await page.goto('/#/bible-in-year');
            await expect(labels(page)).toHaveCount(5); // Genesis 20-21, Job 9-10 and Proverbs
            const plans = await openPlans(page, language);
            await expect(plans.getByRole('radio', { name: t.first })).toBeChecked();
            await plans.getByRole('radio', { name: t.gospel }).check();
            await expect(plans.getByRole('status')).toHaveCount(0);
            expect(await page.evaluate(() => localStorage.getItem('bible_plan'))).toBe('gospel-2027');
            await page.keyboard.press('Escape');
            await expect(settingsWindow(page).getByRole('button', { name: t.line })).toContainText(t.name);
            await page.keyboard.press('Escape');
            await expect(page.locator('.date-text')).toHaveText(/ 10$/);
            await expect(labels(page).last()).toHaveText(language === 'es' ? 'Marcos 1:1-24' : 'Mark 1:1-24');
            await expect(page.locator('.reading-section-sacred').last()).toContainText(t.label);

            await (await openPlans(page, language)).getByRole('radio', { name: t.first }).check();
            expect(await page.evaluate(() => localStorage.getItem('bible_plan'))).toBeNull();
            expect(await stored(page, 'bible_completed_days')).toEqual(upTo(9));
        });

        test('Easter Sunday: Play All reads the Gospel last, and the day is complete', async ({ page, context }) => {
            await start(context, '2027-03-28', upTo(86), language, { bible_plan: 'gospel-2027' });
            await page.goto('/#/bible-in-year');
            await expect(labels(page)).toHaveText(t.easter);
            const said = await listen(page);
            await button(page, t.playAll).click();
            await expect.poll(async () => await stored(page, 'bible_completed_days'), { timeout: 20_000 }).toEqual(upTo(87));
            const phrases = await said();
            const gospel = phrases.indexOf(t.label);
            expect(gospel).toBeGreaterThan(0);
            expect(phrases[gospel + 1]).toMatch(language === 'es' ? /^Juan, 20, versículos 1 al 18/ : /^John, 20, verses 1 to 18/);
        });

        test('quick play on Home reads the Gospel too', async ({ page, context }) => {
            await start(context, '2027-03-28', upTo(86), language, { bible_plan: 'gospel-2027' });
            await page.goto('/');
            const said = await listen(page);
            await button(page, t.quick).click();
            await expect.poll(async () => await stored(page, 'bible_completed_days'), { timeout: 20_000 }).toEqual(upTo(87));
            expect((await said()).some((phrase) => phrase.startsWith(t.label))).toBe(true);
        });

        test('with another start date, Settings says that the feasts come on other days', async ({ page, context }) => {
            await start(context, '2027-01-02', [], language, { bible_start_date: '2026-12-01' });
            await page.goto('/#/home');
            const plans = await openPlans(page, language);
            await expect(plans.getByRole('status')).toHaveCount(0);
            await plans.getByRole('radio', { name: t.gospel }).check();
            await expect(plans.getByRole('status')).toContainText(t.note);
        });
    });
}

test.describe('with the real Bible', () => {
    for (const language of ['en', 'es'] as const) for (const day of [41, 85, 86, 87, 136, 221, 300, 332, 345, 359, 365]) {
        test(`day ${day} opens with all its texts, ${language}`, async ({ page, context }) => {
            await context.unroute(BIBLE_BOOK);
            await start(context, addDays('2027-01-01', day - 1), upTo(day - 1), language, { bible_plan: 'gospel-2027' });
            await page.goto('/#/bible-in-year');
            await expect(page.locator('.date-text')).toHaveText(new RegExp(` ${day}$`));
            await expect(page.locator('.reading-section-sacred').last()).toContainText(WORDS[language].label);
            await expect(page.locator('.missing-text')).toHaveCount(0);
            const cards = page.locator('.reading-card-sacred');
            await cards.last().locator('.card-summary-row').click();
            expect((await cards.last().locator('.card-content-expanded p').first().innerText()).trim()).toMatch(/\p{L}.{20}/u);
            expect(await page.locator('.sacred-content').innerText()).not.toMatch(/undefined|null|\[\d|###/);
        });
    }
});
