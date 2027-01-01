/** Phase 1.3: export, import, undo, restore points and past journeys, as a person uses them. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
    expect, heavyUser, nextButton, openSettingsWhilePraying, rosaryCard, settingsWindow, startPraying, startWithData, stepOnScreen, stored, test,
} from './app';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../src/test/fixtures/${name}.json`, import.meta.url), 'utf8'));
const full = fixture('backup-v1-full');
const otherBibleStart = fixture('backup-v1-other-bible-start');

const everything = (page: Page) => page.evaluate(() => ({ ...localStorage }) as Record<string, string>);

/** What belongs to the person: not the app's own notes, nor what it writes again by itself. */
const personal = (all: Record<string, string>) =>
    Object.fromEntries(Object.entries(all).filter(([key]) => !/^(rosary_settings|last_active_|import_undo|SYSTEM_PRE|e2e_)/.test(key)));

async function openImport(page: Page) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
    await settingsWindow(page).getByRole('button', { name: 'Import Data Backup' }).click();
}

const importWindow = (page: Page) => page.getByRole('dialog', { name: 'Import Data Backup' });

async function chooseFile(page: Page, content: unknown, name = 'backup.json') {
    await importWindow(page).locator('input[type="file"]').setInputFiles({
        name, mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
    });
}

const row = (page: Page, section: string) => importWindow(page).locator(`tr[data-section="${section}"]`);
const importButton = (page: Page) => importWindow(page).getByRole('button', { name: 'Import', exact: true });
const finished = (page: Page) => importWindow(page).getByText('Import finished');

const FILE = /In the file.*Oct 21, 2026 · 40 days/;

test.describe('import', () => {
    test('B-14: different Bible journeys ask once, and the other one is kept', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await openImport(page);
        await chooseFile(page, otherBibleStart);

        await expect(importButton(page)).toBeDisabled();
        await expect(importWindow(page).getByText('Choose a Bible journey first.')).toBeVisible();
        await importWindow(page).getByRole('radio', { name: FILE }).check();
        await expect(row(page, 'bible')).toContainText('40');
        await importButton(page).click();

        await expect(finished(page)).toBeVisible();
        expect(await stored(page, 'bible_completed_days')).toHaveLength(40);
        expect(await stored(page, 'bible_journey_archive_v1')).toMatchObject([{ start_date: '2026-09-24', completed_days: { length: 90 } }]);
        // The copy from the last Bible reset is no longer deleted.
        expect((await everything(page)).bible_backup_days).toBe(heavyUser.bible_backup_days);
    });

    test('B-15: after looking at Replace, Merge still merges', async ({ page, context }) => {
        await startWithData(context, { ...heavyUser, rosary_prayer_history: '[{"date":"2020-01-01","mysteryType":"joyful"}]' });
        await openImport(page);
        await chooseFile(page, full);

        await importWindow(page).getByRole('radio', { name: /^Replace/ }).check();
        await expect(importWindow(page).getByText('1 Rosary on this device is not in the file and would be removed.')).toBeVisible();
        await importWindow(page).getByRole('radio', { name: /^Merge/ }).check();
        await expect(row(page, 'rosary')).toContainText('401');
        await importButton(page).click();

        await expect(finished(page)).toBeVisible();
        expect(await stored(page, 'rosary_prayer_history')).toHaveLength(401);
    });

    test('B-16: reflections and inspirations arrive, and are on the Saved page', async ({ page }) => {
        await openImport(page);
        await chooseFile(page, full);
        await expect(row(page, 'ai')).toContainText('10');
        await importButton(page).click();
        await expect(importWindow(page).getByText('Added: 10 saved reflections and inspirations')).toBeVisible();
        expect(await stored(page, 'ai_saved_reflections')).toEqual(full.data.ai_saved_reflections);
        expect(await stored(page, 'sermonAI_saved_sermons')).toEqual(full.data.sermonAI_saved_sermons);
    });

    for (const mode of ['Merge', 'Replace'] as const) {
        test(`Undo after ${mode} brings back the exact old text`, async ({ page, context }) => {
            await startWithData(context, heavyUser);
            await openImport(page);
            const before = personal(await everything(page));
            const file = structuredClone(otherBibleStart);
            file.data.rosary_prayer_history = [{ date: '2020-01-01', mysteryType: 'joyful' }];
            await chooseFile(page, file);
            await importWindow(page).getByRole('radio', { name: new RegExp(`^${mode}`) }).check();
            if (mode === 'Merge') await importWindow(page).getByRole('radio', { name: FILE }).check();
            await importButton(page).click();
            await expect(finished(page)).toBeVisible();
            expect(personal(await everything(page))).not.toEqual(before);

            await importWindow(page).getByRole('button', { name: 'Undo import' }).click();
            await expect(importWindow(page).getByRole('heading', { name: 'Import undone' })).toBeVisible();
            expect(personal(await everything(page))).toEqual(before);
        });
    }

    test('Undo later, from the same window, keeps what was prayed since', async ({ page }) => {
        await openImport(page);
        await chooseFile(page, full);
        await importButton(page).click();
        await expect(finished(page)).toBeVisible();
        await page.evaluate(() => {
            const history = JSON.parse(localStorage.getItem('rosary_prayer_history')!);
            localStorage.setItem('rosary_prayer_history', JSON.stringify([...history, { date: '2026-12-23', mysteryType: 'glorious' }]));
        });

        await openImport(page);
        await expect(importWindow(page).getByText(/Your last import: Dec 23, 2026/)).toBeVisible();
        await importWindow(page).getByRole('button', { name: 'Undo import' }).click();
        await importWindow(page).getByRole('button', { name: 'Tap again to undo' }).click();
        await expect(importWindow(page).getByRole('heading', { name: 'Import undone' })).toBeVisible();
        expect(await stored(page, 'rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
        expect(await stored(page, 'sacred_prayer_history')).toBeNull();

        await openImport(page);
        await expect(importWindow(page).getByRole('button', { name: 'Undo import' })).toHaveCount(0);
    });

    test('only the ticked sections are imported', async ({ page }) => {
        await openImport(page);
        await chooseFile(page, full);
        for (const section of ['rosary', 'bible', 'readings', 'ai', 'settings']) await row(page, section).getByRole('checkbox').uncheck();
        await importButton(page).click();
        await expect(finished(page)).toBeVisible();
        expect(await stored(page, 'sacred_prayer_history')).toHaveLength(120);
        expect(await stored(page, 'rosary_prayer_history')).toBeNull();
        expect(await stored(page, 'ai_saved_reflections')).toBeNull();
    });

    test('other files are refused with a clear message, and nothing changes', async ({ page }) => {
        await openImport(page);
        const before = await everything(page);
        await chooseFile(page, { name: 'something else', version: '1.0.0' });
        await expect(importWindow(page).getByRole('alert')).toHaveText('This file is not a Praying the Rosary backup.');
        await chooseFile(page, { version: '9.0', data: full.data });
        await expect(importWindow(page).getByRole('alert')).toContainText('newer version of the app');
        expect(await everything(page)).toEqual(before);
        // The right file still works afterwards.
        await chooseFile(page, full, 'backup.txt');
        await expect(row(page, 'rosary')).toContainText('400');
        await expect(importWindow(page).getByRole('alert')).toHaveCount(0);
    });

    test('a full storage changes nothing and says so', async ({ page }) => {
        await openImport(page);
        await chooseFile(page, full);
        const before = await everything(page);
        await page.evaluate(() => {
            const setItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key: string, value: string) {
                if (key === 'sacred_prayer_history') throw new DOMException('full', 'QuotaExceededError');
                setItem.call(this, key, value);
            };
        });
        await importButton(page).click();
        await expect(importWindow(page).getByRole('alert')).toContainText('Nothing was imported and nothing was changed.');
        expect(await everything(page)).toEqual(before);
    });

    test('in Spanish', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await page.goto('/');
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await settingsWindow(page).getByRole('button', { name: /^Language/ }).click();
        await settingsWindow(page).getByRole('button', { name: 'Gestión de Datos' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Importar Datos' }).click();
        const spanish = page.getByRole('dialog', { name: 'Importar Datos' });
        await spanish.locator('input[type="file"]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(otherBibleStart)) });
        await expect(spanish.getByText('El otro recorrido se conserva en Configuración → Gestión de Datos → Recorridos anteriores.')).toBeVisible();
        await spanish.getByRole('radio', { name: /En este dispositivo/ }).check();
        // The file was made in English, and would switch the app back to it.
        await spanish.getByRole('checkbox', { name: /^Configuración/ }).uncheck();
        await spanish.getByRole('button', { name: 'Importar', exact: true }).click();
        await expect(spanish.getByText('Importación terminada')).toBeVisible();
        await spanish.getByRole('button', { name: 'Deshacer importación' }).click();
        await expect(spanish.getByRole('heading', { name: 'Importación deshecha' })).toBeVisible();
    });
});

test.describe('every screen shows the new numbers without reloading', () => {
    test('Home and Progress', async ({ page }) => {
        await openImport(page);
        await expect(page.locator('.prayer-card', { hasText: 'BIBLE' })).toContainText('Day 1 of 365');
        await expect(rosaryCard(page).getByLabel('Completed today')).toHaveCount(0);
        const file = structuredClone(full);
        file.data.rosary_prayer_history.push({ date: '2026-12-23', mysteryType: 'glorious' });
        await chooseFile(page, file);
        await importButton(page).click();
        await importWindow(page).getByRole('button', { name: 'Done' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Close' }).click();

        await expect(page.locator('.prayer-card', { hasText: 'BIBLE' })).toContainText('Day 91 of 365');
        await expect(rosaryCard(page).getByLabel('Completed today')).toBeVisible();
        await rosaryCard(page).click();
        await page.getByRole('button', { name: 'Progress', exact: true }).click();
        const thisYear = file.data.rosary_prayer_history.filter(({ date }: { date: string }) => date.startsWith('2026')).length;
        await expect(page.locator('.enhanced-stats-container-v2')).toContainText(`Total Rosaries${thisYear}`);
    });

    test('settings: start dates, language and text size at once', async ({ page }) => {
        await openImport(page);
        const file = structuredClone(full);
        Object.assign(file.data.rosary_settings, { language: 'es', fontSize: 'xl' });
        await chooseFile(page, file);
        await importButton(page).click();
        await expect(page.getByRole('dialog', { name: 'Importar Datos' }).getByText('Importación terminada')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-font-size', 'xl');
        await page.getByRole('dialog', { name: 'Importar Datos' }).getByRole('button', { name: 'Listo' }).click();
        await expect(settingsWindow(page)).toContainText('Oct 23, 2025');
        expect(await stored(page, 'rosary_settings')).toMatchObject({ language: 'es', fontSize: 'xl' });
    });

    test('the Bible screen, with settings opened on it', async ({ page }) => {
        await page.goto('/');
        await page.locator('.prayer-card', { hasText: 'BIBLE' }).click();
        await page.locator('.settings-button, .icon-btn, button').filter({ has: page.locator('.lucide-settings') }).first().click();
        await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Import Data Backup' }).click();
        await chooseFile(page, full);
        await importButton(page).click();
        await importWindow(page).getByRole('button', { name: 'Done' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
        await expect(page.getByText(/Day 91/).first()).toBeVisible();
    });

    test('quick play stops before an import, and saves nothing afterwards', async ({ page }) => {
        await page.addInitScript(() => {
            // Every prayer takes a while, so the Rosary is still going when the import begins.
            let timer = 0;
            Object.assign(window.speechSynthesis, {
                cancel: () => clearTimeout(timer),
                speak: (utterance: SpeechSynthesisUtterance) => {
                    utterance.onstart?.(new Event('start') as SpeechSynthesisEvent);
                    timer = window.setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 200);
                },
            });
        });
        const progress = async () => (await everything(page)).rosary_prayer_progress_glorious;
        await page.goto('/');
        await page.getByRole('button', { name: 'Play Rosary' }).click();
        await expect.poll(progress).toBeTruthy();
        const early = await progress();
        await expect.poll(progress).not.toBe(early);

        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Import Data Backup' }).click();
        await chooseFile(page, full);
        await importButton(page).click();
        await expect(finished(page)).toBeVisible();
        const after = await everything(page);
        await page.waitForTimeout(1500);
        expect(await everything(page)).toEqual(after);
        await expect(page.getByRole('button', { name: 'Play Rosary', includeHidden: true })).toHaveCount(1);
    });
});

// ─── Restore points and past journeys ──────────────────────────────────────

const openData = async (page: Page) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
};
const pray = (page: Page, date: string) => page.evaluate((day) => {
    const history = JSON.parse(localStorage.getItem('rosary_prayer_history') ?? '[]');
    localStorage.setItem('rosary_prayer_history', JSON.stringify([...history, { date: day, mysteryType: 'glorious' }]));
    localStorage.setItem('rosary_last_completed', day);
}, date);

test.describe('restore points', () => {
    const points = (page: Page) => page.getByRole('dialog', { name: 'Restore points' });
    const openPoints = async (page: Page) => {
        await openData(page);
        await settingsWindow(page).getByRole('button', { name: 'Restore points' }).click();
    };

    test('save one, pray, go back after seeing the difference, and undo from the message', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await openPoints(page);
        await points(page).getByRole('button', { name: 'Save a restore point now' }).click();
        await expect(points(page).getByText('Restore point saved.')).toBeVisible();
        const saved = points(page).locator('li', { hasText: 'Saved by you' });
        await expect(saved).toContainText('400 Rosaries · 120 days of Sacred Prayers · 90 Bible days');
        await pray(page, '2026-12-23');

        await saved.getByRole('button', { name: 'Restore' }).click();
        await expect(points(page).getByText('1 Rosary on this device now is not in this restore point and would be removed.')).toBeVisible();
        await points(page).getByRole('button', { name: 'Restore everything to this point' }).click();
        await expect(page.getByText('Everything is back to that restore point.')).toBeVisible();
        await expect(settingsWindow(page)).toHaveCount(0);
        expect(await stored(page, 'rosary_prayer_history')).toHaveLength(400);

        await page.getByRole('button', { name: 'Undo' }).click();
        await expect.poll(async () => ((await stored(page, 'rosary_prayer_history')) as unknown[]).length).toBe(401);
        await expect(rosaryCard(page).getByLabel('Completed today')).toBeVisible();
    });

    test('a restore can be undone later from the same list', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await openPoints(page);
        await points(page).getByRole('button', { name: 'Save a restore point now' }).click();
        await pray(page, '2026-12-23');
        await points(page).locator('li', { hasText: 'Saved by you' }).getByRole('button', { name: 'Restore' }).click();
        const before = await everything(page);
        await points(page).getByRole('button', { name: 'Restore everything to this point' }).click();
        await expect(page.getByText('Everything is back to that restore point.')).toBeVisible();

        await openPoints(page);
        const undo = points(page).locator('li', { hasText: 'Before a restore or undo' });
        await expect(undo).toContainText('401 Rosaries');
        await undo.getByRole('button', { name: 'Restore' }).click();
        await points(page).getByRole('button', { name: 'Restore everything to this point' }).click();
        await expect.poll(async () => personal(await everything(page))).toEqual(personal(before));
    });

    test('saving a fourth own point first says which one it removes', async ({ page }) => {
        await openPoints(page);
        const save = points(page).getByRole('button', { name: 'Save a restore point now' });
        const own = points(page).locator('li', { hasText: 'Saved by you' });
        for (let count = 1; count <= 3; count++) {
            await save.click();
            await expect(own).toHaveCount(count);
        }
        // The first restore point of the month is kept for months, so there is one more before anything is removed.
        const start = Date.now();
        while (await save.isVisible() && Date.now() - start < 5000) {
            const count = await own.count();
            await save.click();
            await expect.poll(async () => (await own.count()) > count || !(await save.isVisible())).toBe(true);
        }
        const count = await own.count();
        await expect(points(page).getByText(/^You can keep 3 of your own\. Saving this one removes yours from Dec 23, 2026/)).toBeVisible();
        await points(page).getByRole('button', { name: 'Tap again to save' }).click();
        await expect(points(page).getByText('Restore point saved.')).toBeVisible();
        await expect(own).toHaveCount(count);
    });

    test('from inside a prayer, the prayer goes back too', async ({ page }) => {
        await startPraying(page);
        await nextButton(page).click();
        await nextButton(page).click();
        const open = async () => {
            await openSettingsWhilePraying(page);
            await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
            await settingsWindow(page).getByRole('button', { name: 'Restore points' }).click();
        };
        await open();
        await points(page).getByRole('button', { name: 'Save a restore point now' }).click();
        await expect(points(page).getByText('Restore point saved.')).toBeVisible();
        await points(page).getByRole('button', { name: 'Close' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
        const step = await stepOnScreen(page);
        await nextButton(page).click();
        await expect.poll(() => stepOnScreen(page)).not.toEqual(step);

        await open();
        await points(page).locator('li', { hasText: 'Saved by you' }).getByRole('button', { name: 'Restore' }).click();
        await points(page).getByRole('button', { name: 'Restore everything to this point' }).click();
        await expect(page.getByText('Everything is back to that restore point.')).toBeVisible();
        await expect.poll(() => stepOnScreen(page)).toEqual(step);
    });
});

test.describe('past Bible journeys', () => {
    const journeys = (page: Page) => page.getByRole('dialog', { name: 'Past journeys' });
    const bibleCard = (page: Page) => page.locator('.prayer-card', { hasText: 'BIBLE' });

    test('Restore Bible Progress keeps the days read since the reset, and I can go back to them', async ({ page, context }) => {
        await startWithData(context, {
            ...heavyUser, bible_start_date: '2026-12-21', bible_completed_days: '[1,2]', bible_completed_chapters: '{"3":["Genesis 5"]}',
        });
        await openData(page);
        await settingsWindow(page).getByRole('button', { name: 'Restore Bible Progress' }).click();
        await expect(settingsWindow(page).getByRole('button', { name: 'Restore Bible Progress' })).toHaveCount(0);
        expect(await stored(page, 'bible_completed_days')).toEqual(JSON.parse(heavyUser.bible_backup_days));

        await settingsWindow(page).getByRole('button', { name: 'Past journeys' }).click();
        await expect(journeys(page).locator('li')).toContainText('Started Dec 21, 2026 · 2 days');
        await journeys(page).getByRole('button', { name: 'Make this my current journey' }).click();
        await journeys(page).getByRole('button', { name: 'Tap again to switch' }).click();
        await expect(journeys(page).getByRole('status')).toContainText('Started Dec 21, 2026 · 2 days');
        await expect(journeys(page).locator('li')).toContainText('Started Aug 1, 2026');
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 3: ['Genesis 5'] });

        await journeys(page).getByRole('button', { name: 'Close' }).click();
        await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
        await expect(bibleCard(page)).toContainText('Day 3 of 365');
    });

    test('a second Bible reset keeps the journey from before the first one', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await openData(page);
        const reset = settingsWindow(page).getByRole('button', { name: 'Reset Bible in a Year Progress' });
        await reset.click();
        await reset.click();
        await expect.poll(() => stored(page, 'bible_completed_days')).toBeNull();
        // Before it, the copy held the journey of August; now it holds the 90 days that were current.
        expect(await stored(page, 'bible_backup_days')).toHaveLength(90);
        await settingsWindow(page).getByRole('button', { name: /^Past journeys/ }).click();
        await expect(journeys(page).locator('li')).toHaveCount(1);
        await expect(journeys(page).locator('li')).toContainText('Started Aug 1, 2026');
    });
});

// ─── Saving and the reminder ───────────────────────────────────────────────

const gear = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true });
const reminder = (page: Page) => settingsWindow(page).getByText('It is a good time to save a backup of your prayers.');

test.describe('the backup reminder', () => {
    test('a dot on Home and on the Rosary home, never on a prayer screen; an export takes it away', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await page.goto('/');
        await expect(page.locator('.backup-dot')).toHaveCount(1);
        await expect(gear(page)).toHaveAccessibleDescription('It is a good time to save a backup of your prayers.');
        await rosaryCard(page).click();
        await expect(page.locator('.icon-btn .backup-dot')).toHaveCount(1);
        await page.getByRole('button', { name: 'Pray', exact: true }).click();
        await expect(page.locator('.mystery-screen-container')).toBeVisible();
        await expect(page.locator('.backup-dot')).toHaveCount(0);

        await page.goto('/');
        await gear(page).click();
        await expect(reminder(page)).toBeVisible();
        const download = page.waitForEvent('download');
        await settingsWindow(page).getByRole('button', { name: 'Back up', exact: true }).click();
        expect((await download).suggestedFilename()).toBe('holy_rosary_backup_2026-12-23.json');
        await expect(reminder(page)).toHaveCount(0);
        await expect(page.locator('.backup-dot')).toHaveCount(0);
    });

    test('"Not now" hides it', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await page.goto('/');
        await gear(page).click();
        await settingsWindow(page).getByRole('button', { name: 'Not now' }).click();
        await expect(reminder(page)).toHaveCount(0);
        await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
        await page.reload();
        await expect(rosaryCard(page)).toBeVisible();
        await expect(page.locator('.backup-dot')).toHaveCount(0);
    });

    test('nothing for someone who has just started', async ({ page }) => {
        await page.goto('/');
        await gear(page).click();
        await expect(settingsWindow(page).getByRole('button', { name: 'Data Management' })).toBeVisible();
        await expect(reminder(page)).toHaveCount(0);
        await expect(page.locator('.backup-dot')).toHaveCount(0);
    });
});

test.describe('on a phone', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 16; Test Phone) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Mobile Safari/537.36' });

    test('Export opens the share sheet with the file, and it can also be saved as a file', async ({ page, context }) => {
        await startWithData(context, heavyUser);
        await page.addInitScript(() => {
            Object.assign(navigator, {
                canShare: () => true,
                share: async ({ files }: { files: File[] }) => { (window as unknown as { shared: string }).shared = `${files[0].name} ${files[0].size > 1000}`; },
            });
        });
        await openData(page);
        await settingsWindow(page).getByRole('button', { name: 'Export Spiritual Data' }).click();
        await expect.poll(() => page.evaluate(() => (window as unknown as { shared: string }).shared)).toBe('holy_rosary_backup_2026-12-23.txt true');
        const download = page.waitForEvent('download');
        await settingsWindow(page).getByRole('button', { name: 'Save as a file' }).click();
        expect((await download).suggestedFilename()).toBe('holy_rosary_backup_2026-12-23.json');
    });
});

test('days of Daily Readings older than a week are kept', async ({ page, context }) => {
    const old = { 'dailyReadings_completed_2026-01-05': '["usccb-0"]', 'dailyReadings_completed_2026-12-01': '["usccb-0","usccb-1"]' };
    await startWithData(context, old);
    await page.goto('/');
    await page.locator('.prayer-card', { hasText: 'DAILY READINGS' }).click();
    await expect(page.locator('.readings-part-open')).toHaveText(['1:1']);
    expect(await everything(page)).toMatchObject(old);
});
