/**
 * The Rosary gate from docs/Refactor Implementation Plan.md: what must work after every phase.
 * R6, R9, R11, R12 and R13 are in gate-voice.spec.ts and player.spec.ts, and R10 at every size in buttons.spec.ts.
 * R1 without a connection is checked by hand, with a real build.
 *
 * `test.fail()` marks a known bug. It stands right before the one check that fails today,
 * so anything else that breaks is still reported. When the bug is fixed, Playwright says
 * "Expected to fail, but passed": then remove that line.
 */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
    MORNING, TODAY, beadCount, chooseLayout, expect, heavyUser, nextButton, openRosaryHome, progressAt, settingsWindow, startPraying, startWithData, stepOnScreen, stored, test,
} from './app';

const PROGRESS = 'rosary_prayer_progress_glorious';
const HISTORY = 'rosary_prayer_history';
const STEPS = 92;

test.describe('R2: the mystery of the day', () => {
    for (const [day, date, mystery] of [
        ['Sunday', '2026-12-20', 'The Glorious Mysteries'],
        ['Monday', '2026-12-21', 'The Joyful Mysteries'],
        ['Tuesday', '2026-12-22', 'The Sorrowful Mysteries'],
        ['Wednesday', '2026-12-23', 'The Glorious Mysteries'],
        ['Thursday', '2026-12-24', 'The Luminous Mysteries'],
        ['Friday', '2026-12-25', 'The Sorrowful Mysteries'],
        ['Saturday', '2026-12-26', 'The Joyful Mysteries'],
    ]) {
        test(`${day}: ${mystery}, morning and late evening`, async ({ page, context }) => {
            for (const time of ['06:00', '22:30']) {
                await context.clock.setSystemTime(`${date}T${time}:00-06:00`);
                await openRosaryHome(page);
                await expect(page.locator('.mystery-card-title')).toHaveText(mystery);
                await expect(page.locator('.mystery-card-subtitle')).toContainText(day);
            }
        });
    }
});

test(`R3: Next goes through all ${STEPS} steps to the completion screen`, async ({ page }) => {
    await startPraying(page);
    for (let step = 0; step < STEPS - 1; step++) {
        // Nothing is saved until the person does something (T1.2.3).
        const saved = step === 0 ? null : expect.objectContaining({ currentStepIndex: step });
        await expect.poll(() => stored(page, PROGRESS), { intervals: [10, 20, 50] }).toEqual(saved);
        await expect.poll(async () => (await stepOnScreen(page)).title.trim(), { message: `title of step ${step}`, intervals: [10, 20, 50] }).not.toBe('');
        await expect.poll(async () => (await stepOnScreen(page)).text.trim(), { message: `text of step ${step}`, intervals: [10, 20, 50] }).not.toBe('');
        await nextButton(page).click();
    }
    await expect(page.locator('.completion-title')).toHaveText('Rosary Completed');
    await expect(page.locator('.rosary-complete-set')).toHaveText('The Glorious Mysteries');
    expect(await stored(page, PROGRESS)).toMatchObject({ currentStepIndex: STEPS - 1 });
});

/** Prays to step 40, closes the tab at `leaveAt`, opens a new one at `returnAt`. */
async function leaveAndReturn(page: Page, leaveAt: string, returnAt: string) {
    const context = page.context();
    await context.clock.setSystemTime(leaveAt);
    await startPraying(page);
    for (let step = 1; step <= 40; step++) await nextButton(page).click();
    await expect.poll(() => stored(page, PROGRESS)).toMatchObject({ currentStepIndex: 40 });
    const before = await stepOnScreen(page);
    await page.close();

    await context.clock.setSystemTime(returnAt);
    const reopened = await context.newPage();
    await startPraying(reopened);
    return { before, reopened };
}

test('R4: leave at step 40, close the tab, reopen: resumes at step 40', async ({ page }) => {
    const { before, reopened } = await leaveAndReturn(page, MORNING, `${TODAY}T10:45:00-06:00`);
    expect(before.text).not.toBe('');
    await expect.poll(() => stepOnScreen(reopened)).toEqual(before);
    expect(await stored(reopened, PROGRESS)).toMatchObject({ currentStepIndex: 40 });
});

test('R5: leave at 5:50 PM, return at 7:10 PM US Central: still at step 40', async ({ page }) => {
    const { before, reopened } = await leaveAndReturn(page, `${TODAY}T17:50:00-06:00`, `${TODAY}T19:10:00-06:00`);
    await expect.poll(() => stepOnScreen(reopened)).toEqual(before);
    expect(await stored(reopened, PROGRESS)).toMatchObject({ currentStepIndex: 40 });
});

test('R7: quick play from start to finish records the Rosary', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Play Rosary' }).click();
    await expect(page.getByRole('button', { name: 'Stop Rosary' })).toBeVisible();
    // The app waits half a second between prayers; the clock skips those waits.
    await expect(async () => {
        await page.clock.runFor(3_000);
        expect(await page.evaluate(() => localStorage.getItem('rosary_last_completed'))).toBe(TODAY);
    }).toPass({ intervals: [0], timeout: 45_000 });
    const once = [{ date: TODAY, mysteryType: 'glorious' }];
    expect(await stored(page, HISTORY), 'recorded before the blessing is said').toEqual(once);
    expect(await stored(page, PROGRESS)).toMatchObject({ currentStepIndex: STEPS - 1 });
    await page.clock.runFor(3_000);
    await expect(page.getByRole('button', { name: 'Play Rosary' })).toBeVisible();

    // Opening it, or finishing it again on screen the same day, does not count twice.
    await openRosaryHome(page);
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    await expect(page.locator('.completion-title')).toBeVisible();
    expect(await stored(page, HISTORY)).toEqual(once);
    await page.evaluate((key) => localStorage.removeItem(key), PROGRESS);
    await openRosaryHome(page);
    await page.getByRole('button', { name: 'Prayers', exact: true }).click();
    await page.getByRole('button', { name: 'I Completed the Rosary' }).click();
    await expect(page.locator('.completion-title')).toBeVisible();
    expect(await stored(page, HISTORY)).toEqual(once);
});

test('R8: finishing on screen records exactly one history entry', async ({ page, context }) => {
    await startWithData(context, { ...heavyUser, ...progressAt(STEPS - 3) });
    const before = JSON.parse(heavyUser[HISTORY]);
    const after = [...before, { date: TODAY, mysteryType: 'glorious' }];

    await startPraying(page);
    await nextButton(page).click();
    expect(await stored(page, HISTORY)).toEqual(before);
    await nextButton(page).click();
    await expect(page.locator('.completion-title')).toBeVisible();
    await expect.poll(() => stored(page, HISTORY)).toEqual(after);

    // Seeing the completion screen again, also after reopening the app, adds nothing.
    await page.getByRole('button', { name: 'Return Home' }).click();
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    await expect(page.locator('.completion-title')).toBeVisible();
    await openRosaryHome(page);
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    await expect(page.locator('.completion-title')).toBeVisible();
    expect(await stored(page, HISTORY)).toEqual(after);
});

test.describe('R10: text, image and beads show, and nothing is cut off at the bottom', () => {
    for (const layout of ['cinematic', 'classic']) {
        test(layout, async ({ page, context }) => {
            await startWithData(context, progressAt(12)); // The fifth Hail Mary of the first decade
            await startPraying(page);
            if (layout === 'classic') await chooseLayout(page, 'classic');

            await expect(page.locator(`.${layout}-container .prayer-text`).first()).toBeInViewport();
            await expect(page.locator(`.${layout}-container .prayer-text`).first()).toContainText('Hail Mary, full of grace');
            // The Our Father, ten Hail Marys and the Glory Be. On a phone the present one is in the middle.
            await expect(page.locator('.bead')).toHaveCount(12);
            await expect(page.locator('.bead.is-prayed')).toHaveCount(5);
            await expect(beadCount(page)).toHaveText('Hail Mary 5 of 10');
            await expect(page.locator('.bead.is-now')).toBeInViewport({ ratio: 1 });
            await expect(page.locator('.bead-decade').last()).toBeInViewport({ ratio: 1 });
            const image = page.locator('.mystery-art-frame img');
            await expect(image).toBeInViewport();
            await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);

            const buttons = page.locator('.mystery-nav-btn');
            await expect(buttons).toHaveCount(5);
            const bottoms = await buttons.evaluateAll((all) =>
                all.map((button) => ({ name: button.getAttribute('aria-label'), bottom: Math.round(button.getBoundingClientRect().bottom) })),
            );
            const cutOff = bottoms.filter(({ bottom }) => bottom > page.viewportSize()!.height);
            expect(cutOff).toEqual([]);
        });
    }
});

/** R14 with a file of this version, and with one of the version before Phase 1.3. */
for (const version of ['2.0', '1.0'] as const) {
    test(`R14: export, clear the site data, import a v${version} file: history, streaks and start dates are identical`, async ({ page, context, emptyPhone }, testInfo) => {
        const openDataSettings = async (on: Page) => {
            await on.goto('/');
            await on.getByRole('button', { name: 'Settings', exact: true }).click();
            await settingsWindow(on).getByRole('button', { name: 'Data Management' }).click();
        };
        const statsOnProgress = async (on: Page) => {
            await openRosaryHome(on);
            await on.getByRole('button', { name: 'Progress', exact: true }).click();
            await expect(on.locator('.faithful-days')).toBeVisible();
            // The file of before has no history of the Daily Readings
            return (await on.locator(version === '2.0' ? '.progress-card' : '.faithful-days, .year-card').allInnerTexts()).join('\n');
        };
        /** The exact stored text: also the order of every list must be the same. */
        const prayerDataIn = (all: Record<string, string>) =>
            Object.fromEntries(Object.entries(all).filter(([key]) =>
                /_history$|_start_date$|_last_completed$|^bible_completed_|^dailyReadings_completed_|^ai_saved_|_saved_sermons$/.test(key) &&
                (version === '2.0' || (!key.startsWith('bible_backup_') && key !== 'dailyReadings_history' && key !== 'sacred_last_completed'))));
        const prayerData = async (on: Page) => prayerDataIn(await on.evaluate(() => ({ ...localStorage })));

        await startWithData(context, heavyUser);
        const statsBefore = await statsOnProgress(page);
        const dataBefore = await prayerData(page);
        expect(dataBefore).toEqual(prayerDataIn(heavyUser));
        expect(Object.keys(dataBefore)).toEqual(expect.arrayContaining([
            HISTORY, 'sacred_prayer_history', 'rosary_start_date', 'sacred_start_date', 'bible_start_date', 'ai_saved_reflections', 'sermonAI_saved_sermons']));

        let file = 'src/test/fixtures/backup-v1-full.json';
        if (version === '2.0') {
            await openDataSettings(page);
            const download = page.waitForEvent('download');
            await page.getByRole('button', { name: 'Export Spiritual Data' }).click();
            expect((await download).suggestedFilename()).toBe(`holy_rosary_backup_${TODAY}.json`);
            file = testInfo.outputPath('backup.json');
            await (await download).saveAs(file);
        }
        expect(JSON.parse(readFileSync(file, 'utf8')).version).toBe(version);

        const phone = await emptyPhone();
        await openDataSettings(phone);
        expect(await stored(phone, HISTORY)).toBeNull();
        await phone.getByRole('button', { name: 'Import Data Backup' }).click();
        await phone.locator('input[type="file"]').setInputFiles(file);
        await phone.getByRole('button', { name: 'Import', exact: true }).click();
        await expect(phone.getByText('Import finished')).toBeVisible();

        expect(await prayerData(phone)).toEqual(dataBefore);
        expect(await statsOnProgress(phone)).toBe(statsBefore);
        expect(statsBefore).toMatch(/longest streak/i);
    });
}
