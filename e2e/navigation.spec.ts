/** Phase 1.4: Back closes the window on top, then leaves the screen, and never closes the app from inside. */
import type { Page } from '@playwright/test';
import {
    TODAY, expect, heavyUser, nextButton, openOptions, openRosaryHome, openSettingsWhilePraying, progressAt, rosaryCard, settingsWindow, startPraying, startWithData, stepOnScreen, stored, test,
} from './app';

const cards = (page: Page) => page.locator('button.prayer-card');
const card = (page: Page, name: string) => page.locator('button.prayer-card', { hasText: name });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const rosaryHome = (page: Page) => page.locator('.mystery-card-title');
const sacredAt = (step: number, date = TODAY) => ({
    rosary_prayer_progress_sacred_prayers: JSON.stringify({ mysteryType: 'sacred_prayers', currentStepIndex: step, date, language: 'en' }),
});

const openCard = (name: string) => async (page: Page) => {
    await page.goto('/');
    await card(page, name).click();
};
const openTab = (name: string) => async (page: Page) => {
    await openRosaryHome(page);
    await button(page, name).click();
};

/** Every screen: how a person gets there, its address, and the screen Back goes to. */
const SCREENS: Record<string, { open: (page: Page) => Promise<unknown>; address: string; back: string }> = {
    'Rosary home': { open: openRosaryHome, address: 'home', back: 'prayer-selection' },
    Mysteries: { open: openTab('Mysteries'), address: 'mysteries', back: 'home' },
    Prayers: { open: openTab('Prayers'), address: 'prayers', back: 'home' },
    Progress: { open: openTab('Progress'), address: 'progress', back: 'home' },
    Rosary: { open: startPraying, address: 'prayer', back: 'home' },
    'Sacred Prayers': { open: openCard('SACRED'), address: 'sacred-prayers', back: 'prayer-selection' },
    'Daily Readings': { open: openCard('READINGS'), address: 'daily-readings', back: 'prayer-selection' },
    Bible: { open: openCard('BIBLE'), address: 'bible-in-year', back: 'prayer-selection' },
    'Inspiration AI': { open: openCard('INSPIRATION'), address: 'inspiration-ai', back: 'prayer-selection' },
};
const at = (address: string) => new RegExp(`#/${address}$`);

for (const [name, { open, address, back }] of Object.entries(SCREENS)) {
    test(`${name}: Back goes to the screen before, and from Home it leaves the app`, async ({ page }) => {
        await open(page);
        await expect(page).toHaveURL(at(address));
        await page.goBack();
        await expect(page).toHaveURL(at(back));
        await expect(back === 'home' ? rosaryHome(page) : cards(page).first()).toBeVisible();
        if (back === 'home') {
            await page.goBack();
            await expect(cards(page)).toHaveCount(5);
        }
        await page.goBack();
        await expect(page, 'nothing is left over in the history').toHaveURL('about:blank');
    });
}

test.describe('Back closes a window, and the screen under it stays', () => {
    type Step = [open: (page: Page) => Promise<unknown>, shown: string];
    const settings: Step = [(page) => button(page, 'Settings').click(), '.settings-modal-v2'];
    const options: Step = [openOptions, '.prayer-options'];
    const settingsWhilePraying: Step = [openSettingsWhilePraying, '.settings-modal-v2'];
    const inSettings = (name: string | RegExp, shown: string): Step => [(page) => settingsWindow(page).getByRole('button', { name }).first().click(), shown];
    const inData = (name: string): Step => [async (page) => {
        await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
        await settingsWindow(page).getByRole('button', { name }).click();
    }, '.import-modal'];
    const press = (name: string | RegExp, shown: string): Step => [(page) => button(page, name).first().click(), shown];

    const cases: [screen: keyof typeof SCREENS | 'Home', name: string, steps: Step[]][] = [
        ['Home', 'Settings', [settings]],
        ['Home', 'text size', [settings, inSettings(/Text Size/, '.settings-picker')]],
        ['Home', 'start dates', [settings, inSettings('EDIT', '.settings-dates')]],
        ['Home', 'version', [settings, inSettings('View version information', '.version-modal')]],
        ['Home', 'import', [settings, inData('Import Data Backup')]],
        ['Home', 'restore points', [settings, inData('Restore points')]],
        ['Home', 'past journeys', [settings, inData('Past journeys Bible')]],
        ['Home', 'AI', [press('Ask AI Companion', '.ai-modal')]],
        ['Rosary home', 'Settings', [settings]],
        ['Rosary home', 'Learn More', [press('Learn More', '.learn-more')]],
        ['Mysteries', 'clear all progress', [press('Clear All Progress', '.confirm-modal')]],
        ['Rosary', 'prayer options', [options]],
        ['Rosary', 'Settings', [settingsWhilePraying]],
        ['Rosary', 'text size', [settingsWhilePraying, inSettings(/Text Size/, '.settings-picker')]],
        ['Rosary', 'skipping prayers', [[(page) => page.locator('.bead-decade').last().click(), '.confirm-modal']]],
        ['Rosary', 'Learn More', [press('Learn More', '.learn-more')]],
        ['Sacred Prayers', 'Settings', [settings]],
        ['Sacred Prayers', 'progress', [press('Progress', '.sacred-progress')]],
        ['Daily Readings', 'Settings', [settings]],
        ['Daily Readings', 'AI topics, then the chat', [press('Ask AI Companion', '.ai-topic-modal')]],
        ['Bible', 'Settings', [settings]],
        ['Bible', 'AI topics', [press('Ask AI Companion', '.ai-topic-modal')]],
        ['Inspiration AI', 'Settings', [settings]],
    ];
    for (const [screen, name, steps] of cases) {
        test(`${screen}: ${name}`, async ({ page, context }) => {
            // Something begun, so that every window can be opened.
            await startWithData(context, { ...heavyUser, ...progressAt(12), ...sacredAt(3) });
            if (screen === 'Home') await page.goto('/');
            else await SCREENS[screen].open(page);
            const address = screen === 'Home' ? 'prayer-selection' : SCREENS[screen].address;
            await expect(page).toHaveURL(at(address));

            for (const [open, shown] of steps) {
                await open(page);
                await expect(page.locator(shown).last()).toBeVisible();
            }
            for (const [, shown] of [...steps].reverse()) {
                await page.goBack();
                await expect(page.locator(shown)).toHaveCount(0);
                await expect(page).toHaveURL(at(address));
            }
            await page.goBack();
            await expect(page).toHaveURL(screen === 'Home' ? 'about:blank' : at(SCREENS[screen].back));
        });
    }

    test('Bible: its progress and the question before starting the year again', async ({ page, context }) => {
        await startWithData(context, { ...heavyUser, bible_start_date: '2025-12-24', bible_completed_days: JSON.stringify(Array.from({ length: 365 }, (_, i) => i + 1)) });
        await openCard('BIBLE')(page);
        await button(page, 'View Progress').click();
        await expect(page.getByRole('heading', { name: 'Stats Overview' })).toBeVisible();
        await page.goBack();
        await expect(page.getByRole('heading', { name: 'Stats Overview' })).toHaveCount(0);
        await button(page, 'Begin a new journey').click();
        await expect(page.getByRole('heading', { name: 'Begin a new journey?' })).toBeVisible();
        await page.goBack();
        await expect(page.getByRole('heading', { name: 'Begin a new journey?' })).toHaveCount(0);
        await expect(page).toHaveURL(at('bible-in-year'));
        expect(await stored(page, 'bible_completed_days')).toHaveLength(365);
    });

    test('a window replaced by another is one step, and a window closed by its own button leaves none', async ({ page }) => {
        await openCard('READINGS')(page);
        await button(page, 'Ask AI Companion').click();
        await page.locator('.ai-topic-modal').getByText(/Chat|Ask/).first().click();
        await expect(page.locator('.ai-modal')).toBeVisible();
        await expect(page.locator('.ai-topic-modal')).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('.ai-modal')).toHaveCount(0);
        await expect(page).toHaveURL(at('daily-readings'));

        for (let round = 0; round < 3; round++) {
            await button(page, 'Settings').click();
            await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
            await expect(page.locator('.settings-modal-v2')).toHaveCount(0);
        }
        await page.waitForTimeout(200);
        await page.goBack();
        await expect(cards(page)).toHaveCount(5);
        // Forward opens the screen again, without any window.
        await page.goForward();
        await expect(page.locator('h1', { hasText: 'Daily Readings' })).toBeVisible();
        await expect(page.locator('.settings-modal-v2')).toHaveCount(0);
    });
});

test.describe('leaving a prayer with Back', () => {
    // The voice of the Rosary goes on: see player.spec.ts
    for (const [name, open, step, key, after] of [
        ['Sacred Prayers', openCard('SACRED'), sacredAt(3), 'rosary_prayer_progress_sacred_prayers', 'prayer-selection'],
    ] as const) {
        test(`${name}: the audio stops, the step is kept, and it goes on from there`, async ({ page, context }) => {
            await startWithData(context, { ...heavyUser, ...step });
            await open(page);
            await page.evaluate(() => {
                const heard = { said: 0, cancelled: 0 };
                Object.assign(window, { heard });
                window.speechSynthesis.speak = () => { heard.said++; };
                window.speechSynthesis.cancel = () => { heard.cancelled++; };
            });
            const heard = () => page.evaluate(() => ({ ...(window as unknown as { heard: { said: number; cancelled: number } }).heard }));
            await page.locator('.nav-btn-audio').click();
            await expect.poll(async () => (await heard()).said).toBeGreaterThan(0);
            const before = { ...(await heard()), step: (await stored(page, key)).currentStepIndex };

            await page.goBack();
            await expect(page).toHaveURL(at(after));
            await page.waitForTimeout(1000);
            expect((await heard()).cancelled).toBeGreaterThan(before.cancelled);
            expect((await heard()).said, 'nothing more is said').toBe(before.said);
            expect((await stored(page, key)).currentStepIndex).toBe(before.step);
        });
    }

    test('after the last prayer Back goes to the Rosary home, and the Rosary counts once', async ({ page, context }) => {
        await startWithData(context, progressAt(90));
        await startPraying(page);
        await nextButton(page).click();
        await expect(page).toHaveURL(at('complete'));
        await page.goBack();
        await expect(rosaryHome(page)).toBeVisible();
        await page.goForward();
        await expect(page).toHaveURL(at('home'));
        await expect(rosaryHome(page)).toBeVisible();
        await page.goBack();
        await expect(cards(page)).toHaveCount(5);
        expect(await stored(page, 'rosary_prayer_history')).toHaveLength(1);
    });
});

test.describe('opening the app at an address', () => {
    test('opens the known screens, and Back goes through the app', async ({ page }) => {
        for (const { address, back } of Object.values(SCREENS).filter(({ address }) => !['prayer', 'sacred-prayers'].includes(address))) {
            await page.goto('about:blank');
            await page.goto(`/#/${address}`);
            await expect(page).toHaveURL(at(address));
            await expect(page.locator('.loading-screen')).toHaveCount(0);
            await page.goBack();
            await expect(page).toHaveURL(at(back));
        }
    });

    test('an unknown address, the finished screens and the language choice open the start', async ({ page }) => {
        for (const [address, opened] of [['nonsense', 'prayer-selection'], ['sacred-complete', 'prayer-selection'], ['language', 'prayer-selection'], ['complete', 'home'], ['prayer', 'home'], ['sacred-prayers', 'prayer-selection']]) {
            await page.goto('about:blank');
            await page.goto(`/#/${address}`);
            await expect(page, address).toHaveURL(at(opened));
        }
        expect(await stored(page, 'rosary_prayer_history')).toBeNull();
        expect(await stored(page, 'sacred_prayer_history')).toBeNull();
    });

    test('a prayer opens only while it is unfinished today', async ({ page, context }) => {
        await startWithData(context, { ...progressAt(12), ...sacredAt(3) });
        await page.goto('/#/prayer');
        await expect(page.locator('.mystery-screen-container')).toBeVisible();
        const { text } = await stepOnScreen(page);
        expect(text).toContain('Hail Mary');
        await page.goto('about:blank');
        await page.goto('/#/sacred-prayers');
        await expect(page).toHaveURL(at('sacred-prayers'));

        // Finished: its address must not record it again.
        await page.evaluate((all) => { for (const [key, value] of Object.entries(all)) localStorage.setItem(key, value); }, { ...progressAt(91) });
        await page.goto('about:blank');
        await page.goto('/#/prayer');
        await expect(rosaryHome(page)).toBeVisible();
        expect(await stored(page, 'rosary_prayer_history')).toBeNull();
    });

    test('a reload keeps the screen and the way back; an address typed by hand works too', async ({ page }) => {
        await openTab('Progress')(page);
        await page.reload();
        await expect(page).toHaveURL(at('progress'));
        await page.evaluate(() => { window.location.hash = '#/daily-readings'; });
        await expect(page.locator('h1', { hasText: 'Daily Readings' })).toBeVisible();
        for (const before of ['progress', 'home', 'prayer-selection']) {
            await page.goBack();
            await expect(page).toHaveURL(at(before));
        }
    });

    test('?debug=1 stays in the address', async ({ page }) => {
        await page.goto('/?debug=1');
        await rosaryCard(page).click();
        await expect(page).toHaveURL(/\/\?debug=1#\/home$/);
    });
});

test('the focus goes to the heading of the new screen', async ({ page, context }) => {
    await startWithData(context, { ...heavyUser, ...progressAt(12), ...sacredAt(3) });
    await page.goto('/');
    await expect(cards(page)).toHaveCount(5);
    expect(await page.evaluate(() => document.activeElement?.tagName), 'not when the app starts').toBe('BODY');
    const focused = () => page.evaluate(() => document.activeElement?.textContent);
    for (const [name, { open }] of Object.entries(SCREENS)) {
        await open(page);
        await expect.poll(focused, name).toMatch(/\S/);
        expect(await page.evaluate(() => document.activeElement?.matches('h1, .prayer-title')), name).toBe(true);
    }
    await page.goBack();
    await expect.poll(focused).toBe('CHOOSE PRAYER');
});

test('clearing progress on Mysteries stays there, without loading the app again', async ({ page, context }) => {
    await startWithData(context, { ...heavyUser, ...progressAt(40) });
    let loads = 0;
    page.on('load', () => { loads++; });
    await openTab('Mysteries')(page);
    const glorious = page.locator('.mystery-card-wrapper', { hasText: 'Glorious' });
    await expect(glorious).toContainText('%');
    await glorious.getByRole('button', { name: 'Clear progress' }).click();
    await expect(page.locator('.confirm-modal-message')).toContainText('Clear progress for The Glorious Mysteries?');
    await page.goBack();
    await expect(page.locator('.confirm-modal')).toHaveCount(0);
    await expect(glorious).toContainText('%');
    await glorious.getByRole('button', { name: 'Clear progress' }).click();
    await page.locator('.confirm-modal .ui-button-danger').click();
    await expect(glorious).not.toContainText('%');
    await expect(page).toHaveURL(at('mysteries'));
    expect(await page.evaluate(() => localStorage.getItem('rosary_prayer_progress_glorious'))).toBeNull();
    expect(loads).toBe(1);
});
