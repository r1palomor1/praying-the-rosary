/** Phase 2.1: every button of the Rosary can be reached, does something, and has a name in the chosen language. */
import type { Page } from '@playwright/test';
import { expect, heavyUser, openRosaryHome, progressAt, startWithData, stored, test } from './app';

const at = (address: string) => new RegExp(`#/${address}$`);

test.describe('R10: at every screen and text size nothing is cut off', () => {
    for (const [width, height] of [[375, 812], [690, 829], [768, 1024], [1280, 800]]) {
        for (const language of ['en', 'es']) {
            test(`${width}x${height}, ${language}`, async ({ page, context }) => {
                await page.setViewportSize({ width, height });
                await startWithData(context, { ...progressAt(12), rosary_settings: JSON.stringify({ language }) });
                await page.goto('/#/prayer');
                for (const layout of ['cinematic', 'classic']) {
                    for (const size of ['normal', 'large', 'xl']) {
                        await page.evaluate((name) => document.documentElement.setAttribute('data-font-size', name), size);
                        await expect(page.locator(`.${layout}-text`).first()).toBeVisible();
                        const where = `${layout}, text size ${size}`;
                        const problems = await page.evaluate(() => {
                            const found: string[] = [];
                            const buttons = [...document.querySelectorAll<HTMLElement>('.mystery-nav-btn')];
                            const name = (button: HTMLElement) => button.getAttribute('aria-label') ?? '?';
                            const bar = document.querySelector('.mystery-bottom-nav')!.getBoundingClientRect();
                            if (buttons.length !== 5) found.push(`${buttons.length} buttons`);
                            let right = 0;
                            for (const button of [...buttons].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)) {
                                for (const part of [button, ...button.querySelectorAll<HTMLElement>('.mystery-nav-label, .audio-icon-wrapper')]) {
                                    const box = part.getBoundingClientRect();
                                    if (box.bottom > innerHeight || box.top < bar.top || box.left < 0 || box.right > innerWidth) found.push(`${name(button)} is cut off`);
                                    if (part.scrollWidth > part.clientWidth + 1 && part !== button) found.push(`the text of ${name(button)} is cut off`);
                                }
                                const box = button.getBoundingClientRect();
                                if (box.left < right - 0.5) found.push(`${name(button)} overlaps the one before`);
                                right = box.right;
                            }
                            const play = document.querySelector('.nav-btn-audio')!.getBoundingClientRect();
                            if (Math.abs(play.x + play.width / 2 - (bar.x + bar.width / 2)) > 1) found.push('Play is not in the middle');
                            for (const button of document.querySelectorAll<HTMLElement>('.header-top-row button')) {
                                const { width: w, height: h, right: r } = button.getBoundingClientRect();
                                if (w < 44 || h < 44 || r > innerWidth) found.push(`${name(button)} is ${w}x${h}`);
                            }
                            if (document.documentElement.scrollWidth > innerWidth) found.push('the page can be moved sideways');
                            return found;
                        });
                        expect(problems, where).toEqual([]);
                    }
                    await page.evaluate(() => document.documentElement.setAttribute('data-font-size', 'normal'));
                    if (layout === 'cinematic') await page.locator('.layout-mode-btn-header').click();
                }
            });
        }
    }
});

test('with the largest text on a phone, the end of a long prayer can be moved above the buttons', async ({ page, context }) => {
    await startWithData(context, { rosary_settings: JSON.stringify({ language: 'es', fontSize: 'xl' }) });
    await page.goto('/');
    for (const [step, end] of [[3, /vida eterna\. Amén\.$/], [86, /Jesucristo\. Amén\.$/]] as const) {
        await page.evaluate((entry) => localStorage.setItem('rosary_prayer_progress_glorious', entry), progressAt(step).rosary_prayer_progress_glorious);
        await page.goto(`/?${step}#/prayer`);
        const text = page.locator('.cinematic-text').last();
        await expect(text).toHaveText(end);
        const covered = () => page.evaluate(() => {
            document.querySelector('.cinematic-content')!.scrollTop = 1e6;
            window.scrollTo({ top: 1e6, behavior: 'instant' });
            const texts = document.querySelectorAll('.cinematic-text');
            return texts[texts.length - 1].getBoundingClientRect().bottom - document.querySelector('.mystery-bottom-nav')!.getBoundingClientRect().top;
        });
        await expect.poll(covered, `step ${step}`).toBeLessThanOrEqual(0);
    }
});

test('Pray works from all four tabs, and opens the mystery that is shown', async ({ page, context }) => {
    // An unfinished session of other mysteries, from this morning
    const session = { date: '2026-12-23', mysterySetType: 'joyful', currentMysteryNumber: 3, currentBeadNumber: 4, completed: false, language: 'en' };
    await startWithData(context, { ...progressAt(12), rosary_session: JSON.stringify(session) });
    await openRosaryHome(page);
    for (const tab of ['Home', 'Mysteries', 'Prayers', 'Progress']) {
        if (tab !== 'Home') await page.getByRole('button', { name: tab, exact: true }).click();
        await page.getByRole('button', { name: 'Pray', exact: true }).click();
        await expect(page, tab).toHaveURL(at('prayer'));
        await expect(page.locator('.mystery-set-name').first(), tab).toHaveText('The Glorious Mysteries');
        await expect(page.locator('.bead-active'), tab).toHaveCount(5);
        // The stored session keeps its shape. As before, only Pray on Home stores one.
        if (tab === 'Home') expect(await stored(page, 'rosary_session')).toEqual({ ...session, mysterySetType: 'glorious', currentMysteryNumber: 1, currentBeadNumber: 0 });
        await page.getByRole('button', { name: 'Home', exact: true }).click();
        await expect(page.locator('.mystery-card-title')).toHaveText('The Glorious Mysteries');
    }
});

/** Everything a person reads, and everything a screen reader says. */
const words = (page: Page) =>
    page.evaluate(() => {
        const labels = [...document.querySelectorAll('[aria-label], [title], [alt]')].flatMap((element) => ['aria-label', 'title', 'alt'].map((name) => element.getAttribute(name)));
        const texts = [...document.querySelectorAll('body *')].flatMap((element) =>
            [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && !element.matches('.material-icons, .material-symbols-outlined, style, script')).map((node) => node.textContent),
        );
        return [...labels, ...texts].map((text) => (text ?? '').trim()).filter((text) => /[a-z]{2}/i.test(text));
    });

test('in Spanish no English is left in the Rosary, the calendar or what a screen reader says', async ({ page, context }) => {
    test.slow();
    await startWithData(context, { ...heavyUser, ...progressAt(12) });
    const visit = async (language: string) => {
        await page.goto('/');
        await page.evaluate((lang) => {
            localStorage.setItem('rosary_settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('rosary_settings') ?? '{}'), language: lang }));
        }, language);
        const seen: Record<string, string[]> = {};
        for (const address of ['prayer-selection', 'home', 'mysteries', 'prayers', 'progress', 'prayer']) {
            await page.goto(`/?${language}#/${address}`);
            await expect(page.locator('h1, .mystery-set-name').first()).toBeVisible();
            seen[address] = await words(page);
        }
        for (const step of [1, 6, 7, 21, 82, 87, 90]) {
            await page.evaluate((entry) => localStorage.setItem('rosary_prayer_progress_glorious', entry), progressAt(step).rosary_prayer_progress_glorious);
            await page.goto(`/?${language}${step}#/prayer`);
            await expect(page.locator('.mystery-set-name').first()).toBeVisible();
            seen[`step ${step}`] = await words(page);
        }
        await page.locator('.nav-btn-audio + .mystery-nav-btn').click();
        await expect(page.locator('.completion-title')).toBeVisible();
        seen.complete = await words(page);
        return seen;
    };
    const english = await visit('en');
    const spanish = await visit('es');
    const left = Object.entries(spanish).flatMap(([screen, texts]) => texts.filter((text) => english[screen].includes(text) && !/^Test weekday$|^\d.*[AP]M$/.test(text)).map((text) => `${screen}: ${text}`));
    expect([...new Set(left)]).toEqual([]);
});

test('quick play shows the same step as the prayer screen, in Spanish too', async ({ page, context }) => {
    await startWithData(context, { ...progressAt(12), rosary_settings: JSON.stringify({ language: 'es' }) });
    await page.goto('/');
    await page.evaluate(() => { window.speechSynthesis.speak = () => {}; });
    const card = page.locator('button.prayer-card', { hasText: /ROSARIO/i });
    await expect(card).toContainText('13%');
    await page.getByRole('button', { name: 'Rezar el Rosario con audio' }).click();
    await expect(card).toContainText('Ave María • 5 de 10 • Fruto:');
    await card.click();
    await expect(page.locator('.bead-active')).toHaveCount(5);
    await expect(page.locator('.mystery-progress')).toContainText('13%');
});
