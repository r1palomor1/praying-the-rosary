/** Phase 1.2: progress that never loses your place. The unit tests cover the details. */
import type { Page } from '@playwright/test';
import { TODAY, expect, heavyUser, nextButton, openRosaryHome, openSettingsWhilePraying, progressAt, rosaryCard, settingsWindow, startPraying, startWithData, stepOnScreen, stored, test } from './app';

const GLORIOUS = 'rosary_prayer_progress_glorious';
const LUMINOUS = 'rosary_prayer_progress_luminous';
const HISTORY = 'rosary_prayer_history';
const TOMORROW = '2026-12-24'; // A Thursday, so the Rosary of the day is Luminous.
const LAST_NIGHT = Date.parse(`${TODAY}T23:50:00-06:00`);

const progress = (mysteryType: string, currentStepIndex: number, savedAt: number, date = TODAY) => ({
    [`rosary_prayer_progress_${mysteryType}`]: JSON.stringify({ mysteryType, currentStepIndex, date, savedAt, language: 'en' }),
});
const card = (page: Page) => page.locator('.resume-card');
const openSacredPrayers = async (page: Page) => {
    await page.goto('/');
    await page.locator('button.prayer-card', { hasText: 'SACRED' }).click();
    await expect(page.locator('.mystery-screen-container')).toBeVisible();
};
const everythingStored = (page: Page) => page.evaluate(() => ({ ...localStorage }));

test.describe('opening and closing a prayer without doing anything changes no progress', () => {
    for (const [name, open] of [['Rosary', startPraying], ['Sacred Prayers', openSacredPrayers]] as const) {
        test(name, async ({ page, context }) => {
            await context.clock.setSystemTime(`${TOMORROW}T09:00:00-06:00`);
            await startWithData(context, {
                ...heavyUser,
                ...progress('luminous', 14, LAST_NIGHT),
                ...progress('glorious', 40, LAST_NIGHT),
                ...progress('sacred_prayers', 9, LAST_NIGHT),
            });
            await page.goto('/');
            await expect(rosaryCard(page)).toBeVisible();
            const before = await everythingStored(page);
            await open(page);
            await page.waitForTimeout(300);
            await page.goto('/');
            await expect(rosaryCard(page)).toBeVisible();
            const after = await everythingStored(page);
            // The session only says that the Rosary screen is open. It holds no place in the prayer.
            for (const all of [before, after]) delete all.rosary_session;
            expect(after).toEqual(before);
        });
    }
});

test.describe("last night's Rosary", () => {
    /** Prays to step 40 at 11:50 PM, closes the app, opens it at 12:10 AM. */
    const returnAfterMidnight = async (page: Page) => {
        const context = page.context();
        await context.clock.setSystemTime(`${TODAY}T23:45:00-06:00`);
        await startWithData(context, progressAt(38));
        await startPraying(page);
        await context.clock.setSystemTime(LAST_NIGHT);
        await nextButton(page).click();
        await nextButton(page).click();
        await expect.poll(() => stored(page, GLORIOUS)).toMatchObject({ currentStepIndex: 40 });
        const before = await stepOnScreen(page);
        await page.close();
        await context.clock.setSystemTime(`${TOMORROW}T00:10:00-06:00`);
        const reopened = await context.newPage();
        await openRosaryHome(reopened);
        await expect(card(reopened)).toContainText("Continue last night's Rosary");
        await expect(card(reopened)).toContainText('Glorious Mysteries, 3rd decade');
        await expect(reopened.locator('.mystery-card-title')).toHaveText('The Luminous Mysteries');
        return { before, page: reopened };
    };

    test('Continue goes on at the same step and records it today', async ({ page: first }) => {
        const { before, page } = await returnAfterMidnight(first);
        await card(page).getByRole('button', { name: 'Continue' }).click();
        await expect.poll(() => stepOnScreen(page)).toEqual(before);

        // Left again half-way: the card comes back at the new step, and today's mystery is still offered.
        await nextButton(page).click();
        await expect.poll(() => stored(page, GLORIOUS)).toMatchObject({ currentStepIndex: 41 });
        await openRosaryHome(page);
        await expect(page.locator('.mystery-card-title')).toHaveText('The Luminous Mysteries');
        await card(page).getByRole('button', { name: 'Continue' }).click();
        for (let step = 42; step <= 91; step++) await nextButton(page).click();
        await expect(page.locator('.completion-title')).toHaveText('Rosary Completed');
        await expect(page.locator('.rosary-complete-set')).toHaveText('The Glorious Mysteries');
        await expect.poll(() => stored(page, HISTORY)).toEqual([{ date: TOMORROW, mysteryType: 'glorious' }]);

        await page.getByRole('button', { name: 'Return Home' }).click();
        await expect(page.locator('.mystery-card-title')).toHaveText('The Luminous Mysteries');
        await expect(card(page)).toHaveCount(0);
    });

    test("Start today's opens today's Rosary at the beginning, and the card is gone", async ({ page: first }) => {
        const { page } = await returnAfterMidnight(first);
        await card(page).getByRole('button', { name: "Start today's" }).click();
        await expect(page.locator('.mystery-screen-container')).toBeVisible();
        await expect.poll(async () => (await stepOnScreen(page)).progress).toBe('0%');
        await nextButton(page).click();
        await expect.poll(() => stored(page, LUMINOUS)).toMatchObject({ currentStepIndex: 1, date: TOMORROW });
        expect(await stored(page, 'rosary_prayer_progress_archive_v1')).toMatchObject({ glorious: { currentStepIndex: 40 } });
        await openRosaryHome(page);
        await expect(card(page)).toHaveCount(0);
    });

    test('in Spanish', async ({ page, context }) => {
        await context.clock.setSystemTime(`${TOMORROW}T09:00:00-06:00`);
        await startWithData(context, progress('glorious', 40, LAST_NIGHT));
        await openRosaryHome(page);
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await page.getByRole('button', { name: /^Language/ }).click();
        await page.getByRole('button', { name: 'CERRAR' }).click();
        await expect(card(page)).toContainText('Continuar el Rosario de anoche');
        await expect(card(page)).toContainText('Misterios Gloriosos, tercera decena');
        await expect(card(page).getByRole('button')).toHaveText(['Continuar', 'Empezar el de hoy']);
    });
});

test.describe('Reset Rosary & Sacred Prayers', () => {
    const openCard = (text: string) => async (page: Page) => {
        await page.goto('/');
        await page.locator('button.prayer-card', { hasText: text }).click();
        await expect(rosaryCard(page)).toHaveCount(0);
    };
    const settingsButton = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true }).first();
    /** In the Rosary, Settings are in the prayer options. */
    const prayerOptions = (page: Page) => page.getByRole('button', { name: 'Prayer options', exact: true });
    const resetFromSettings = async (page: Page) => {
        await expect(settingsButton(page).or(prayerOptions(page))).toBeVisible();
        if (await prayerOptions(page).count()) await openSettingsWhilePraying(page);
        else await settingsButton(page).click();
        await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
        const reset = settingsWindow(page).getByRole('button', { name: 'Reset Rosary & Sacred Prayers' });
        await reset.click();
        await reset.click();
        await expect(page.getByText('Progress reset. Your history is safe.')).toBeInViewport({ ratio: 1 });
    };
    /** Prayers in progress of every kind, next to a year of history. */
    const DATA = {
        ...heavyUser,
        ...progress('glorious', 40, Date.parse(`${TODAY}T09:00:00-06:00`)),
        ...progress('joyful', 20, Date.parse(`${TODAY}T08:00:00-06:00`)),
        ...progress('sacred_prayers', 9, Date.parse(`${TODAY}T07:00:00-06:00`)),
        rosary_prayer_progress_archive_v1: JSON.stringify({
            sorrowful: { mysteryType: 'sorrowful', currentStepIndex: 30, date: '2026-12-22', savedAt: Date.parse('2026-12-22T22:00:00-06:00'), language: 'en' },
        }),
        rosary_last_completed: TODAY,
        sacred_last_completed: TODAY,
    };
    const inProgress = (all: Record<string, string>) =>
        Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('rosary_prayer_progress') && !key.endsWith('archive_v1')));
    /** Written by opening screens, not by the reset. */
    const isOpeningNoise = (key: string) =>
        /^(last_active_|debug_|rosary_settings$|rosary_highlight_preference$|rosary_session$|continuous_mode_active$|e2e_)|chunk_progress/.test(key);
    const theRest = (all: Record<string, string>) =>
        Object.fromEntries(Object.entries(all).filter(([key]) => !key.startsWith('rosary_prayer_progress') && !isOpeningNoise(key)));

    for (const [name, open] of [
        ['the first screen', async (page: Page) => { await page.goto('/'); }],
        ['the Rosary home', openRosaryHome],
        ['the Rosary', startPraying],
        ['Sacred Prayers', openSacredPrayers],
        ['Daily Readings', openCard('READINGS')],
        ['Bible in a Year', openCard('BIBLE')],
        ['Inspiration AI', openCard('INSPIRATION')],
    ] as const) {
        test(`from ${name}: the same result, and Undo brings everything back`, async ({ page, context }) => {
            await startWithData(context, DATA);
            await open(page);
            await expect(settingsButton(page).or(prayerOptions(page))).toBeVisible();
            const before = await everythingStored(page);
            await page.evaluate(() => { document.title = 'not reloaded'; });

            await resetFromSettings(page);
            const after = await everythingStored(page);
            expect(inProgress(after)).toEqual({});
            expect(after.rosary_session).toBeUndefined();
            expect(theRest(after)).toEqual(theRest(before));
            expect(JSON.parse(after.rosary_prayer_progress_archive_v1).sorrowful).toMatchObject({ currentStepIndex: 30, hidden: true });

            await page.getByRole('button', { name: 'Undo' }).click();
            await expect(page.getByText('Progress reset. Your history is safe.')).toHaveCount(0);
            const undone = await everythingStored(page);
            expect(inProgress(undone)).toEqual(inProgress(before));
            expect(undone.rosary_prayer_progress_archive_v1).toBe(before.rosary_prayer_progress_archive_v1);
            expect(undone.rosary_session).toBe(before.rosary_session);
            expect(theRest(undone)).toEqual(theRest(before));
            expect(await page.title()).toBe('not reloaded');
        });
    }

    test('inside a prayer it goes to the first prayer, and Undo to the same step', async ({ page, context }) => {
        await startWithData(context, DATA);
        for (const open of [startPraying, openSacredPrayers]) {
            await open(page);
            const before = await stepOnScreen(page);
            const previous = page.getByRole('button', { name: 'Previous', exact: true });
            await expect(previous).toBeEnabled();
            await resetFromSettings(page);
            await expect(previous).toBeDisabled(); // Only at the first prayer
            await page.getByRole('button', { name: 'Undo' }).click();
            await expect.poll(() => stepOnScreen(page)).toEqual(before);
        }
    });

    test('Undo keeps a Rosary finished after the reset', async ({ page, context }) => {
        await startWithData(context, { ...DATA, ...progress('glorious', 1, Date.parse(`${TODAY}T09:00:00-06:00`)) });
        await startPraying(page);
        await resetFromSettings(page);
        for (let step = 1; step <= 91; step++) await nextButton(page).click();
        await expect(page.locator('.completion-title')).toBeVisible();
        await expect.poll(async () => (await stored(page, HISTORY)).at(-1)).toEqual({ date: TODAY, mysteryType: 'glorious' });
        await page.getByRole('button', { name: 'Undo' }).click();
        expect(await stored(page, GLORIOUS)).toMatchObject({ currentStepIndex: 91 });
        expect((await stored(page, HISTORY)).at(-1)).toEqual({ date: TODAY, mysteryType: 'glorious' });
        expect(await stored(page, 'rosary_prayer_progress_joyful')).toMatchObject({ currentStepIndex: 20 });
    });

    test('it stops a quick play, which saves nothing afterwards', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: 'Play Rosary' }).click();
        await expect(async () => {
            await page.clock.runFor(600);
            expect((await stored(page, GLORIOUS))?.currentStepIndex).toBeGreaterThan(2);
        }).toPass({ intervals: [0] });
        await resetFromSettings(page);
        await page.clock.runFor(5_000);
        expect(await stored(page, GLORIOUS)).toBeNull();
        await expect(page.getByRole('button', { name: 'Play Rosary' })).toBeVisible();
    });

    test('it hides the card of last night, and Undo shows it again', async ({ page, context }) => {
        await context.clock.setSystemTime(`${TOMORROW}T09:00:00-06:00`);
        await startWithData(context, progress('glorious', 40, LAST_NIGHT));
        await openRosaryHome(page);
        await expect(card(page)).toBeVisible();
        await resetFromSettings(page);
        await expect(card(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(card(page)).toBeVisible();
    });
});

test.describe('nothing is recorded that was not prayed', () => {
    test('quick play starts at the beginning when the saved Rosary was finished on an earlier day', async ({ page, context }) => {
        await startWithData(context, progress('glorious', 91, Date.parse('2026-12-20T09:00:00-06:00'), '2026-12-20'));
        await page.goto('/');
        await page.getByRole('button', { name: 'Play Rosary' }).click();
        await expect.poll(async () => {
            await page.clock.runFor(600);
            return (await stored(page, GLORIOUS)).date;
        }).toBe(TODAY);
        await page.clock.runFor(1_200);
        const { currentStepIndex } = await stored(page, GLORIOUS);
        expect(currentStepIndex).toBeLessThan(20);
        expect(await page.evaluate(() => localStorage.getItem('rosary_last_completed'))).toBeNull();
    });

    test('tapping a mystery in progress opens it, also when the one of today is done', async ({ page, context }) => {
        // The Mysteries tab has one picture from another site (Phase 6 replaces it).
        await context.route('https://lh3.googleusercontent.com/**', (route) => route.fulfill({ status: 204 }));
        const now = Date.parse(`${TODAY}T09:00:00-06:00`);
        await startWithData(context, { ...progress('glorious', 91, now), ...progress('joyful', 20, now) });
        await openRosaryHome(page);
        await page.getByRole('button', { name: 'Mysteries', exact: true }).click();
        await page.locator('.mystery-card-btn', { hasText: 'Joyful' }).click();
        await expect(page.locator('.mystery-screen-container')).toBeVisible();
        await nextButton(page).click();
        await expect.poll(() => stored(page, 'rosary_prayer_progress_joyful')).toMatchObject({ currentStepIndex: 21 });
        expect(await stored(page, HISTORY)).toBeNull();
    });

    test('finishing one mystery keeps another one that is in progress today', async ({ page, context }) => {
        const now = Date.parse(`${TODAY}T09:00:00-06:00`);
        await startWithData(context, { ...progress('glorious', 90, now), ...progress('joyful', 20, now) });
        await startPraying(page);
        await nextButton(page).click();
        await expect(page.locator('.completion-title')).toHaveText('Rosary Completed');
        await expect(page.locator('.rosary-complete-set')).toHaveText('The Glorious Mysteries');
        expect(await stored(page, 'rosary_prayer_progress_joyful')).toMatchObject({ currentStepIndex: 20 });
    });
});
