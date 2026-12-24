/** The safety net of Phase 1.1 in a real browser. The unit tests cover the details. */
import type { Page } from '@playwright/test';
import { TODAY, expect, heavyUser, nextButton, progressAt, rosaryCard, startPraying, startWithData, stepOnScreen, stored, test } from './app';

const HISTORY = 'rosary_prayer_history';
const NEARLY_DONE = progressAt(90);

const snapshotsIn = (page: Page) =>
    page.evaluate(
        () =>
            new Promise<{ reason: string; entries: Record<string, string> }[]>((resolve, reject) => {
                const opening = indexedDB.open('rosary-safety');
                opening.onerror = () => reject(opening.error);
                opening.onsuccess = () => {
                    const db = opening.result;
                    if (!db.objectStoreNames.contains('snapshots')) {
                        db.close();
                        return resolve([]);
                    }
                    const all = db.transaction('snapshots').objectStore('snapshots').getAll();
                    all.onsuccess = () => {
                        db.close();
                        resolve(all.result);
                    };
                };
            }),
    );

const finishRosary = async (page: Page) => {
    await startPraying(page);
    await nextButton(page).click();
    await expect(page.locator('.completion-title')).toBeVisible();
};

test('opening the app saves a snapshot of everything stored', async ({ page, context }) => {
    await startWithData(context, heavyUser);
    await page.goto('/');
    await expect(rosaryCard(page)).toBeVisible();
    await expect.poll(async () => (await snapshotsIn(page)).length).toBeGreaterThan(0);
    const [snapshot] = await snapshotsIn(page);
    for (const key of [HISTORY, 'sacred_prayer_history', 'bible_completed_days', 'ai_saved_reflections', 'a_key_from_the_future']) {
        expect(snapshot.entries[key]).toBe(heavyUser[key]);
    }
});

test('the app opens and works without IndexedDB', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await context.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
    await startWithData(context, { ...heavyUser, ...NEARLY_DONE });
    await finishRosary(page);
    expect(await stored(page, HISTORY)).toHaveLength(401);
    expect(errors).toEqual([]);
});

test('a damaged history comes back, with the Rosary just finished', async ({ page, context }) => {
    await startWithData(context, { ...heavyUser, ...NEARLY_DONE });
    await page.goto('/');
    await expect(rosaryCard(page)).toBeVisible();
    await expect.poll(async () => (await snapshotsIn(page)).length).toBeGreaterThan(0);
    await page.evaluate((key) => localStorage.setItem(key, '[{"date":"2026-01-0'), HISTORY);

    await finishRosary(page);
    await expect
        .poll(() => stored(page, HISTORY))
        .toEqual([...JSON.parse(heavyUser[HISTORY]), { date: TODAY, mysteryType: 'glorious' }]);
});

for (const [language, message] of [
    ['English', "Your phone's storage for this app is full. Export a backup in Settings."],
    ['Spanish', 'El almacenamiento del teléfono para esta app está lleno. Exporta una copia de seguridad en Configuración.'],
]) {
    test(`full storage: a message in ${language}, and prayer goes on`, async ({ page }) => {
        await startPraying(page);
        if (language === 'Spanish') {
            await page.getByRole('button', { name: 'Settings', exact: true }).click();
            await page.getByRole('button', { name: /^Language/ }).click();
            await page.getByRole('button', { name: 'CERRAR' }).click();
        }
        // Nothing is saved until the person does something (T1.2.3), so go one step first.
        await page.getByRole('button', { name: language === 'Spanish' ? 'Siguiente' : 'Next', exact: true }).click();
        await expect.poll(() => stored(page, 'rosary_prayer_progress_glorious')).toMatchObject({ currentStepIndex: 1 });
        const step = (await stored(page, 'rosary_prayer_progress_glorious')).currentStepIndex;
        const textBefore = await stepOnScreen(page);
        await page.evaluate(() => {
            Storage.prototype.setItem = () => {
                throw new DOMException('full', 'QuotaExceededError');
            };
        });
        await page.getByRole('button', { name: language === 'Spanish' ? 'Siguiente' : 'Next', exact: true }).click();
        await expect(page.getByText(message)).toBeInViewport({ ratio: 1 });
        expect(await stepOnScreen(page)).not.toEqual(textBefore);
        expect((await stored(page, 'rosary_prayer_progress_glorious')).currentStepIndex).toBe(step);
    });
}
