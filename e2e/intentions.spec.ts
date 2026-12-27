/** T2.3.6: the person's own intentions. They are private, belong to a backup, and change nothing for someone who has none. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { clips, heard, listenToClips } from './clips';
import { expect, heavyUser, nextButton, openOptions, progressAt, settingsWindow, startWithData, stored, takeOverSpeech, test } from './app';

const KEY = 'rosary_intentions_v1';
const STEP = 5;
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const list = (page: Page) => page.locator('.intention-list').first();
const one = (id: string, text: string, more = {}) => ({ id, text, addedOn: '2026-12-20', state: 'active', changedAt: 1, ...more });
const MARIA = 'For Maria Quintanilla, who is ill';
const PEACE = 'Peace in our family';
const TWO = JSON.stringify([one('200-b', MARIA, { decade: 2 }), one('100-a', PEACE)]);

const open = async (page: Page, step: number, { settings = {}, ...data }: { settings?: object } & Record<string, unknown> = {}) => {
    await startWithData(page.context(), { ...progressAt(step), rosary_settings: JSON.stringify({ language: 'en', ...settings }), ...(data as Record<string, string>) });
    await page.goto('/#/prayer');
    await expect(page.locator('.prayer-header')).toBeVisible();
};

const WORDS = {
    en: {
        window: 'Your intentions', field: 'Whom or what do you pray for?', offer: 'Offer it for', second: 'The second decade', whole: 'The whole Rosary', add: 'Add', save: 'Save', edit: 'Edit', remove: 'Delete',
        inSecond: 'In the second decade', editAll: 'Edit your intentions', offered: 'This decade is offered for', mark: 'Mark as answered', thanks: 'Thanksgivings', answered: 'Answered December 23, 2026', again: 'Pray for it again', undo: 'Undo', next: 'Next', none: 'None yet', prays: 'You pray for 2', close: 'Close',
    },
    es: {
        window: 'Tus intenciones', field: '¿Por quién o por qué rezas?', offer: 'Ofrecerla en', second: 'La segunda decena', whole: 'Todo el Rosario', add: 'Añadir', save: 'Guardar', edit: 'Editar', remove: 'Eliminar',
        inSecond: 'En la segunda decena', editAll: 'Editar tus intenciones', offered: 'Esta decena se ofrece por', mark: 'Marcar como respondida', thanks: 'Acciones de gracias', answered: 'Respondida el 23 de diciembre de 2026', again: 'Volver a rezar por ella', undo: 'Deshacer', next: 'Siguiente', none: 'Todavía ninguna', prays: 'Rezas por 2', close: 'Cerrar',
    },
};

for (const language of ['en', 'es'] as const) {
    test(`${language}: written, offered for a decade, changed, answered, deleted, and each of it can be undone`, async ({ page }) => {
        const t = WORDS[language];
        await open(page, STEP, { settings: { language } });
        await openOptions(page);
        await page.getByRole('button', { name: `${t.window} ${t.none}` }).click();
        const sheet = page.getByRole('dialog', { name: t.window });
        const field = sheet.getByLabel(t.field);
        await expect(sheet.getByRole('button', { name: t.add })).toBeDisabled();
        await field.fill(PEACE);
        await sheet.getByRole('button', { name: t.add }).click();
        await expect(field).toHaveValue('');
        await field.fill(`${MARIA}${'x'.repeat(200)}`);
        await expect(field).toHaveValue(/^.{140}$/);
        await field.fill(MARIA);
        await sheet.getByLabel(t.offer).selectOption(t.second);
        await field.press('Enter');
        await expect(sheet.locator('.intentions-list li p')).toHaveText([MARIA, PEACE]);
        await sheet.getByRole('button', { name: t.close }).click();

        // They stand below the prayer, which is as it was
        await expect(list(page).getByRole('listitem')).toHaveText([`${MARIA}${t.inSecond}`, PEACE]);
        await openOptions(page);
        await page.getByRole('button', { name: `${t.window} ${t.prays}` }).click();
        await page.goBack();
        await list(page).getByRole('button', { name: t.editAll }).click();

        const item = (text: string) => sheet.getByRole('listitem').filter({ hasText: text });
        await item(MARIA).getByRole('button', { name: t.edit }).click();
        await expect(field).toBeFocused();
        await field.fill('For Maria and Ana');
        await sheet.getByLabel(t.offer).selectOption(t.whole);
        await sheet.getByRole('button', { name: t.save }).click();
        await expect(item('For Maria and Ana')).not.toContainText(t.second);

        await item(PEACE).getByRole('button', { name: t.mark }).click();
        const thanks = sheet.getByRole('region', { name: t.thanks });
        await expect(thanks.getByRole('listitem')).toContainText([t.answered]);
        await page.getByRole('button', { name: t.undo }).last().click();
        await expect(thanks).toHaveCount(0);
        await item(PEACE).getByRole('button', { name: t.mark }).click();
        await item('For Maria and Ana').getByRole('button', { name: t.remove }).click();
        await expect(item('For Maria and Ana')).toHaveCount(0);
        await page.getByRole('button', { name: t.undo }).last().click();
        await expect(item('For Maria and Ana')).toHaveCount(1);
        await sheet.getByRole('button', { name: t.close }).click();

        // Only what is still prayed for
        await expect(list(page).getByRole('listitem')).toHaveText(['For Maria and Ana']);
        expect((await stored(page, KEY)).map(({ state }: { state: string }) => state)).toEqual(['active', 'answered']);
        await page.reload();
        await expect(list(page).getByRole('listitem')).toHaveText(['For Maria and Ana']);
        await list(page).getByRole('button', { name: t.editAll }).click();
        await thanks.getByRole('button', { name: t.again }).click();
        await expect(thanks).toHaveCount(0);
    });

    test(`${language}: the one of a decade is shown when that decade begins, and there only`, async ({ page }) => {
        const t = WORDS[language];
        for (const mysteryLayout of ['cinematic', 'classic']) {
            await page.goto('about:blank');
            await open(page, 6, { settings: { language, mysteryLayout }, [KEY]: TWO });
            await page.evaluate((layout) => {
                const settings = JSON.parse(localStorage.getItem('rosary_settings')!);
                localStorage.setItem('rosary_settings', JSON.stringify({ ...settings, mysteryLayout: layout }));
                const key = 'rosary_prayer_progress_glorious';
                localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), currentStepIndex: 6 }));
            }, mysteryLayout);
            await page.reload();
            await expect(page.locator('.prayer-title').first()).toBeVisible();
            await expect(page.locator('.intention-list')).toHaveCount(0);
            await page.evaluate(() => {
                const key = 'rosary_prayer_progress_glorious';
                localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), currentStepIndex: 21 }));
            });
            await page.reload();
            await expect(list(page)).toHaveText(`${t.offered}${MARIA}`);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect(page.locator('.mystery-interlude .intention-list')).toHaveText(`${t.offered}${MARIA}`);
            await expect.poll(voice.now).not.toBeNull();
            // Shown, never said: the words of the announcement do not change
            for (let i = 0; i < 6; i++) await voice.finish();
            expect((await voice.said()).join(' ')).not.toContain('Quintanilla');
            expect(await step(page)).toBeGreaterThan(21);
            await expect(page.locator('.intention-list')).toHaveCount(0);
        }
    });
}

const step = async (page: Page) => (await stored(page, 'rosary_prayer_progress_glorious')).currentStepIndex;

test('without intentions the prayer looks and sounds as before, also with the reading switched on', async ({ page }) => {
    await open(page, STEP, { settings: { readIntentions: true }, [KEY]: JSON.stringify([one('100-a', PEACE, { state: 'answered', answeredOn: '2026-12-21' })]) });
    const words = page.locator('.prayer-words');
    await expect(words.locator('> *')).toHaveCount(2);
    await expect(words).toHaveText('Moment of IntentionsIt is time to lift up our hearts in prayer. It is the moment to leave your intentions to pray together for all needs and those of our families.');
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect.poll(voice.now).not.toBeNull();
    await voice.finishUntil(/Resurrection/);
    expect((await voice.said()).join(' ')).toMatch(/^It is time to lift up.* our families\. First Mystery: The Resurrection$/);
});

test('read aloud only when it is switched on, by a voice of the device, and marked while it is said', async ({ page }) => {
    await open(page, STEP, { [KEY]: TWO });
    const voice = await takeOverSpeech(page);
    await list(page).getByRole('button', { name: 'Edit your intentions' }).click();
    const reading = page.getByRole('switch', { name: /^Read them aloud/ });
    await expect(reading).not.toBeChecked();
    await reading.check();
    expect((await stored(page, 'rosary_settings')).readIntentions).toBe(true);
    await page.goBack();
    await audioButton(page).click();
    await expect.poll(voice.now).not.toBeNull();
    await voice.finishUntil(/Maria/);
    expect(await voice.now()).toBe(MARIA);
    await expect(page.locator('.intention-list .is-spoken')).toHaveText(/^For Maria/);
    await expect(page.locator('.intention-list .is-spoken')).toBeInViewport({ ratio: 1 });
    await voice.finish();
    expect(await voice.now()).toBe(PEACE);
    // The one that is being said can be deleted: the Rosary goes on
    await page.evaluate((key) => localStorage.setItem(key, '[]'), KEY);
    await voice.finish();
    await expect.poll(voice.now).toMatch(/Resurrection/);
    expect(await step(page)).toBe(STEP + 1);
});

test.describe('with recordings', () => {
    test.use({ recordings: true });

    for (const when of ['before they are read', 'while one is read'] as const) {
        test(`the phone is locked ${when}: they are left out, and the Rosary goes on`, async ({ page }) => {
            await page.addInitScript(listenToClips, 'quick');
            await open(page, STEP, { settings: { readIntentions: true }, [KEY]: TWO });
            const voice = await takeOverSpeech(page);
            const lock = () => page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            await audioButton(page).click();
            if (when === 'while one is read') await expect.poll(voice.now).toBe(MARIA);
            else await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
            await lock();
            await expect.poll(() => step(page), { timeout: 20_000 }).toBeGreaterThan(STEP + 1);
            await expect(audioButton(page)).toHaveAccessibleName('Stop');
            expect(await voice.said()).toEqual(when === 'while one is read' ? [MARIA] : []);
            const said = (await heard(page)).map(({ id }) => clips('en').get(id)?.text ?? '');
            expect(said.join(' ')).toMatch(/our families\. First Mystery: The Resurrection/);
        });
    }
});

test('they never leave the device: not to the AI, not into the log, not onto the lock screen', async ({ page }) => {
    const sent: string[] = [];
    const logged: string[] = [];
    page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`));
    page.on('console', (message) => logged.push(message.text()));
    await page.context().route('**/api/ai-chat', (route) => route.fulfill({ json: { response: 'Invented answer.' }, headers: { 'access-control-allow-origin': '*' } }));
    await open(page, STEP, { settings: { readIntentions: true, prayerVoice: 'recorded' }, [KEY]: TWO });
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect.poll(voice.now).not.toBeNull();
    await voice.finishUntil(/Maria/);
    const lockScreen = await page.evaluate(() => {
        const { title, artist, album } = navigator.mediaSession.metadata ?? {};
        return [title, artist, album].join(' ');
    });
    expect(lockScreen).toContain('Moment of Intentions');
    // The voice never answers: this is what gets into the log
    await page.clock.runFor(60_000);
    expect(logged.join(' ')).toContain('did not finish');

    await page.goto('/#/prayer-selection');
    await page.getByRole('button', { name: 'Ask AI Companion' }).click();
    await page.locator('dialog[open] input').fill('What is hope?');
    await page.keyboard.press('Enter');
    await expect.poll(() => sent.some((request) => request.includes('What is hope'))).toBe(true);
    for (const text of [...sent, ...logged, lockScreen]) expect(text).not.toMatch(/Quintanilla|Peace in our/);
});

test('they survive export and import on another phone, and the import says so', async ({ page, emptyPhone }, testInfo) => {
    await open(page, STEP, { ...heavyUser, ...progressAt(STEP), [KEY]: TWO });
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsWindow(page).getByRole('button', { name: 'Data Management' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Spiritual Data' }).click();
    const file = testInfo.outputPath('backup.json');
    await (await download).saveAs(file);
    expect(readFileSync(file, 'utf8')).toContain(MARIA);

    const phone = await emptyPhone();
    await startWithData(phone.context(), { [KEY]: JSON.stringify([one('300-c', 'Mine')]), ...progressAt(STEP) });
    await phone.goto('/');
    await phone.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsWindow(phone).getByRole('button', { name: 'Data Management' }).click();
    await settingsWindow(phone).getByRole('button', { name: 'Import Data Backup' }).click();
    const window = phone.getByRole('dialog', { name: 'Import Data Backup' });
    await window.locator('input[type="file"]').setInputFiles(file);
    const row = window.locator('tr[data-section="intentions"]');
    await expect(row).toHaveText(/^Your intentionspart of Rosary123\+2$/);
    await window.getByRole('radio', { name: /^Replace/ }).check();
    await expect(row).toHaveText(/122\+2−1$/);
    await expect(window.getByText('1 intention on this device is not in the file and would be removed.')).toBeVisible();
    await window.getByRole('radio', { name: /^Merge/ }).check();
    await window.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(window.getByText('Added: 2 intentions')).toBeVisible();
    expect((await stored(phone, KEY)).map(({ text }: { text: string }) => text)).toEqual(['Mine', MARIA, PEACE]);
    await phone.goto('/#/prayer');
    await expect(list(phone).getByRole('listitem')).toHaveCount(3);
    await nextButton(phone).click();
    expect((await stored(phone, 'rosary_prayer_progress_glorious')).currentStepIndex).toBe(STEP + 1);
});
