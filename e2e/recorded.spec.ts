/** Phase 2.2: the Rosary in recorded voices, and the items of the Rosary gate with them. The real recordings are used; some tests do not wait for their sound. */
import type { Page, Request } from '@playwright/test';
import { clipNow, clips, finishClip, heard, letTimePass, listenToClips, type Listening } from './clips';
import { expect, openSettingsWhilePraying, progressAt, startWithData, stored, takeOverSpeech, test } from './app';

test.use({ recordings: true });

const PROGRESS = 'rosary_prayer_progress_glorious';
const LITANY = 87;
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const step = async (page: Page) => (await stored(page, PROGRESS))?.currentStepIndex ?? 0;
const WORDS = {
    en: { play: 'Play', stop: 'Stop', pray: 'Pray', next: 'Next', hail: /^Hail Mary/, holy: /^Holy Mary/, settings: 'Settings' },
    es: { play: 'Reproducir', stop: 'Detener', pray: 'Rezar', next: 'Siguiente', hail: /^Dios te salve/, holy: /^Santa María/, settings: 'Configuración' },
};
type Language = keyof typeof WORDS;

/** Sound of the prayer that is really playing now. */
const playingNow = (page: Page) => page.evaluate(() =>
    (window as unknown as Listening).elements.filter((element) => !element.paused && !element.ended && element.currentTime > 0).length);

const pray = async (page: Page, language: Language) => {
    await page.goto('/#/home');
    await page.getByRole('button', { name: WORDS[language].pray, exact: true }).click();
    await expect(audioButton(page)).toHaveAccessibleName(WORDS[language].play);
};
/**
 * Lets the clock run, but not while a sound is on its way: two steps are more than the app waits for one,
 * and they take only milliseconds. Call it before the page opens.
 */
const fairClock = (page: Page) => {
    const onTheirWay = new Set<Request>();
    page.on('request', (request) => { if (request.url().includes('/audio/')) onTheirWay.add(request); });
    page.on('requestfinished', (request) => onTheirWay.delete(request));
    page.on('requestfailed', (request) => onTheirWay.delete(request));
    return async () => {
        await expect.poll(() => onTheirWay.size, { intervals: [5] }).toBe(0);
        await page.clock.runFor(2_000);
    };
};
const hide = (page: Page, hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    Object.defineProperty(document, 'visibilityState', { value: value ? 'hidden' : 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

for (const language of ['en', 'es'] as const) {
    const t = WORDS[language];
    const settings = (more = {}) => ({ rosary_settings: JSON.stringify({ language, ...more }) });

    test.describe(language, () => {
        test('R7: quick play from start to finish: the recordings say all of it, also with the phone locked during the introduction', async ({ page, context }) => {
            await startWithData(context, settings());
            await page.addInitScript(listenToClips, 'quick');
            await page.goto('/#/home');
            const voice = await takeOverSpeech(page);
            await page.locator('.play-all-btn-large').click();
            await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
            expect(await page.evaluate(() => navigator.mediaSession.metadata?.album)).toMatch(language === 'en' ? /Glorious/ : /Gloriosos/);
            await hide(page, true);
            await expect(async () => {
                await letTimePass(page, 3_000);
                expect(await stored(page, 'rosary_prayer_history')).not.toBeNull();
            }).toPass({ intervals: [0], timeout: 50_000 });
            expect(await stored(page, 'rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
            const all = (await heard(page)).map(({ id }) => clips(language).get(id)!.text);
            expect(all[0]).toMatch(language === 'en' ? /^The Glorious Mysteries/ : /^Los Misterios Gloriosos/);
            expect(all.findIndex((text) => (language === 'en' ? /^By the sign/ : /^Por la señal/).test(text))).toBeGreaterThan(6);
            expect(all.length).toBeGreaterThan(280);
            expect(await voice.said()).toEqual([]);
        });

        test('R9: stop, play, Next and Previous: never two voices, and no prayer is skipped', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(12) });
            await page.addInitScript(listenToClips, 'by hand');
            await pray(page, language);
            const now = () => clipNow(page, language);
            await audioButton(page).click();
            await expect.poll(now).toMatch(t.hail);
            await finishClip(page);
            await expect.poll(now).toMatch(t.holy);
            await audioButton(page).click(); // Stop
            expect(await now()).toBeNull();
            await audioButton(page).click(); // It goes on with the second half
            await expect.poll(now).toMatch(t.holy);
            await finishClip(page);
            await expect.poll(now).toMatch(t.hail);
            expect(await step(page)).toBe(13);

            await page.getByRole('button', { name: t.next, exact: true }).click();
            expect(await step(page)).toBe(14);
            expect(await now()).toBeNull();
            await audioButton(page).click();
            await expect.poll(now).toMatch(t.hail);
            // Previous in the short silence between two halves
            await page.evaluate(() => (window as unknown as Listening).endClip());
            await page.getByRole('button', { name: language === 'en' ? 'Previous' : 'Anterior', exact: true }).click();
            await page.clock.runFor(3_000);
            expect(await step(page)).toBe(13);
            expect(await now()).toBeNull();
            for (let tap = 0; tap < 5; tap++) await audioButton(page).click(); // Fast taps on Play and Stop
            await expect.poll(now).toMatch(t.hail);
            await expect(audioButton(page)).toHaveAccessibleName(t.stop);
        });

        test('R12: Learn More opens and closes, and the voice goes on', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(12) });
            await page.addInitScript(listenToClips, 'by hand');
            await pray(page, language);
            const now = () => clipNow(page, language);
            await audioButton(page).click();
            await expect.poll(now).toMatch(t.hail);
            await page.getByRole('button', { name: language === 'en' ? 'Learn More' : 'Profundizar', exact: true }).click();
            await expect(page.locator('.learn-more')).toBeVisible();
            await finishClip(page);
            await expect.poll(now).toMatch(t.holy);
            await finishClip(page);
            await expect.poll(now).toMatch(t.hail);
            expect(await step(page)).toBe(13);
            await page.locator('.learn-more .ui-screen-header-buttons button').last().click();
            await expect(page.locator('.learn-more')).toHaveCount(0);
            await expect(audioButton(page)).toHaveAccessibleName(t.stop);
            expect(await now()).toMatch(t.hail);
        });

        test('R13 and R11: another speed takes effect with the next phrase and is kept; another language too, at the same prayer', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(12) });
            await page.addInitScript(listenToClips, 'by hand');
            await pray(page, language);
            const now = () => clipNow(page, language);
            const speed = async () => (await heard(page)).at(-1)!.speed;
            await audioButton(page).click();
            await expect.poll(now).toMatch(t.hail);
            expect(await speed()).toBeCloseTo(1);
            await openSettingsWhilePraying(page);
            const window = page.locator('.settings-modal-v2').last();
            await window.locator('.settings-speed-slider').fill('1.2');
            await finishClip(page);
            await expect.poll(now).toMatch(t.holy);
            expect(await speed()).toBeCloseTo(1.2 / 0.85);

            const other = language === 'en' ? 'es' : 'en';
            await window.getByRole('button', { name: /^(Language|Idioma)/ }).click();
            await window.locator('.settings-close-button').click();
            expect(await now(), 'this phrase ends in the language in which it began').toMatch(t.holy);
            await finishClip(page);
            await expect.poll(() => clipNow(page, other)).toMatch(WORDS[other].hail);
            expect(await step(page)).toBe(13);

            await page.reload();
            await expect(audioButton(page)).toHaveAccessibleName(WORDS[other].play);
            await audioButton(page).click();
            await expect.poll(() => clipNow(page, other)).toMatch(WORDS[other].hail);
            expect(await speed()).toBeCloseTo(1.2 / 0.85);
        });

        test('R6: a whole Rosary with the phone locked is said by the recordings alone, every prayer once, and is recorded once', async ({ page, context }) => {
            await startWithData(context, settings());
            await page.addInitScript(listenToClips, 'quick');
            const runClock = fairClock(page);
            await pray(page, language);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
            await hide(page, true);
            await expect(async () => {
                await runClock();
                await expect(page.locator('.completion-title')).toBeVisible({ timeout: 5 });
            }).toPass({ intervals: [0], timeout: 50_000 });

            const list = clips(language);
            const said = (await heard(page)).map(({ id }) => list.get(id)!);
            expect(await voice.said(), 'the voice of the phone').toEqual([]);
            expect(said.filter(({ text }) => t.hail.test(text) && text.length < 150 && /Jesus\.|Jesús\.$/.test(text)).length).toBeGreaterThanOrEqual(50);
            expect(said.filter(({ role }) => role === 'response').length).toBeGreaterThan(110);
            expect(await stored(page, 'rosary_prayer_history')).toEqual([{ date: '2026-12-23', mysteryType: 'glorious' }]);
        });

        test('the sentence that is heard is marked exactly, also at another speed, and stays with the locked phone', async ({ page, context }) => {
            await startWithData(context, { ...settings({ speechRate: 1.3 }), ...progressAt(5) });
            await page.addInitScript(listenToClips, 'with sound');
            await pray(page, language);
            await audioButton(page).click();
            const list = clips(language);
            const marked = () => page.locator('.highlighted-sentence').allTextContents();
            const check = async () => {
                const now = (await heard(page)).at(-1)!;
                expect(now.speed).toBeCloseTo(1.3 / 0.85);
                const texts = (await marked()).join('').trim();
                expect((await heard(page)).length > 0 && (texts === '' || list.get(now.id)!.text.startsWith(texts.slice(0, 12)) || texts.includes(list.get(now.id)!.text.slice(0, 12))), `${texts} / ${list.get(now.id)!.text}`).toBe(true);
            };
            await expect.poll(() => playingNow(page)).toBeGreaterThanOrEqual(2); // The prayer, and the silence under it
            await expect.poll(async () => (await marked()).length).toBeGreaterThan(0);
            await check();

            // The phone is locked: it goes on, and into the next prayer
            const before = await step(page);
            await hide(page, true);
            await expect.poll(() => step(page), { timeout: 30_000 }).toBeGreaterThan(before);
            await expect(audioButton(page)).toHaveAccessibleName(t.stop);
            await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(2);
            await hide(page, false);
            await check();
        });

        test('in the Litany exactly the words that are heard are marked; with the voice of the phone, the whole row', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(LITANY) });
            await page.addInitScript(listenToClips, 'by hand');
            await pray(page, language);
            await audioButton(page).click();
            const marks = page.locator('.litany-row-exact .highlighted-sentence');
            let call = '';
            let rows = 0;
            for (let clip = 0; await step(page) === LITANY; clip++) {
                await expect.poll(() => clipNow(page, language)).not.toBeNull();
                if (await step(page) !== LITANY) break;
                const now = clips(language).get((await heard(page)).at(-1)!.id)!;
                await expect(page.locator('.litany-row-exact')).toHaveCount(1);
                const lines = page.locator('.litany-row-exact > div');
                if (now.role === 'leader') {
                    call = now.text;
                    rows++;
                }
                // Where the answer is not shown, the call stays marked while it is said
                const isShown = now.role === 'leader' || await lines.count() === 2;
                await expect(marks, `${clip}: ${now.text}`).toHaveText([isShown ? now.text : call]);
                await expect(page.locator('.litany-row-exact .litany-response-new .highlighted-sentence')).toHaveCount(isShown && now.role === 'response' ? 1 : 0);
                await expect(page.locator('.litany-row-active')).toHaveCount(0);
                await finishClip(page);
            }
            expect(rows).toBeGreaterThan(60);
        });

        test('with the voice of the phone, or with highlighting off, the Litany marks the whole row as before', async ({ page, context }) => {
            await startWithData(context, { ...settings({ prayerVoice: 'phone' }), ...progressAt(LITANY) });
            await page.addInitScript(listenToClips, 'by hand');
            await pray(page, language);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect.poll(() => voice.now()).not.toBeNull();
            for (let phrase = 0; phrase < 5; phrase++) {
                await expect(page.locator('.litany-row-active')).toHaveCount(1);
                await expect(page.locator('.highlighted-sentence, .litany-row-exact')).toHaveCount(0);
                await voice.finish();
            }

            await page.evaluate(() => {
                localStorage.setItem('rosary_settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('rosary_settings')!), prayerVoice: 'recorded' }));
                localStorage.setItem('rosary_highlight_preference', 'true');
            });
            await page.reload();
            await audioButton(page).click();
            await expect.poll(() => clipNow(page, language)).not.toBeNull();
            await expect(page.locator('.litany-row-active')).toHaveCount(1);
            await expect(page.locator('.highlighted-sentence, .litany-row-exact')).toHaveCount(0);
        });

        test('the lock screen names the prayer and stops, continues and turns it', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(46) });
            await page.addInitScript(listenToClips, 'with sound');
            await page.addInitScript(() => {
                const actions: Record<string, () => void> = {};
                Object.assign(window, { actions });
                navigator.mediaSession.setActionHandler = (name, action) => {
                    if (action) actions[name] = action as () => void;
                    else delete actions[name];
                };
            });
            const shown = () => page.evaluate(() => {
                const { metadata, playbackState } = navigator.mediaSession;
                return { title: metadata?.title, album: metadata?.album, artist: metadata?.artist, picture: metadata?.artwork[0]?.src.replace(location.origin, ''), playbackState };
            });
            const press = (name: string) => page.evaluate((action) => (window as unknown as { actions: Record<string, () => void> }).actions[action](), name);
            await pray(page, language);
            await audioButton(page).click();
            await expect.poll(() => shown().then(({ playbackState }) => playbackState)).toBe('playing');
            const { title, album, artist, picture } = await shown();
            expect(title).toBe(language === 'en' ? '3rd Glorious Mystery — The Descent of the Holy Spirit' : '3.er Misterio Glorioso — La Venida del Espíritu Santo');
            expect(album).toMatch(/\/10$/);
            expect(artist).toBe(language === 'en' ? 'Praying the Rosary' : 'Rezando el Rosario');
            expect((await page.request.get(picture!)).headers()['content-type']).toContain('image/');

            await press('pause');
            await expect(audioButton(page)).toHaveAccessibleName(t.play);
            expect((await shown()).playbackState).toBe('paused');
            expect(await playingNow(page)).toBe(0);
            await press('play');
            await expect(audioButton(page)).toHaveAccessibleName(t.stop);
            await expect.poll(() => playingNow(page)).toBeGreaterThan(0);
            await press('nexttrack');
            expect(await step(page)).toBe(47);
            await expect(audioButton(page), 'Next stops the voice, as in the app').toHaveAccessibleName(t.play);
            await press('previoustrack');
            expect(await step(page)).toBe(46);

            // On a screen where it cannot be stopped, the lock screen does not start it either
            await page.goto('/#/daily-readings');
            await expect.poll(() => shown().then((now) => now.title)).toBeUndefined();
        });

        test('one missing file: the phone says that phrase, and the next one is recorded again', async ({ page, context }) => {
            const [holyId] = [...clips(language)].find(([, { text, role }]) => t.holy.test(text) && role === 'response')!;
            await context.route(`**/${holyId}.m4a`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
            await startWithData(context, { ...settings({ speechRate: 1.7 }), ...progressAt(12) });
            await page.addInitScript(listenToClips, 'with sound');
            await pray(page, language);
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect.poll(() => voice.now(), { timeout: 20_000 }).toMatch(t.holy);
            expect(await heard(page)).toHaveLength(1);
            await voice.finish();
            await expect.poll(async () => (await heard(page)).length).toBe(2);
            expect(await step(page)).toBe(13);
            expect(await voice.said()).toHaveLength(1);
        });

        test('downloaded for offline, a Rosary is prayed without internet', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(80) });
            await page.addInitScript(listenToClips, 'quick');
            await pray(page, language);
            await openSettingsWhilePraying(page);
            const window = page.locator('.settings-modal-v2').last();
            await window.getByRole('button', { name: language === 'en' ? 'Download prayers for offline' : 'Descargar oraciones sin conexión' }).click();
            const name = language === 'en' ? 'English' : 'Español';
            await page.getByRole('button', { name: new RegExp(`(Download|Descargar): ${name}`) }).click();
            const remove = page.getByRole('button', { name: new RegExp(`(Remove|Eliminar): ${name}`) });
            await expect(remove).toBeVisible({ timeout: 30_000 });
            await expect(page.locator('.import-modal')).toContainText(/[789][.,]\d MB/);
            await page.goBack();
            await expect(page.locator('.import-modal')).toHaveCount(0);
            await window.locator('.settings-close-button').click();

            const asked: string[] = [];
            await context.route('**/audio/**', (route) => {
                asked.push(route.request().url());
                return route.abort();
            });
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect(async () => {
                await page.clock.runFor(2_000);
                await expect(page.locator('.completion-title')).toBeVisible({ timeout: 5 });
            }).toPass({ intervals: [0], timeout: 30_000 });
            expect(asked).toEqual([]);
            expect(await voice.said()).toEqual([]);
        });

        test('the voices of the phone can be chosen, are heard at once and are kept', async ({ page, context }) => {
            await startWithData(context, { ...settings(), ...progressAt(12) });
            await page.addInitScript(listenToClips, 'with sound');
            await pray(page, language);
            const voice = await takeOverSpeech(page);
            await openSettingsWhilePraying(page);
            await page.locator('.settings-modal-v2').last().getByRole('button', { name: language === 'en' ? /^Voices/ : /^Voces/ }).click();
            const window = page.locator('.import-modal');
            await expect(window.getByRole('radio').first()).toBeChecked();
            await window.getByRole('radio').nth(1).check();
            const [first, second] = language === 'en' ? ['Test David', 'Test Zira'] : ['Test Pablo', 'Test Helena'];
            await window.getByRole('combobox').first().selectOption(first);
            await window.getByRole('combobox').nth(1).selectOption(second);
            await window.getByRole('button', { name: /Response|responde/ }).click();
            expect(await voice.now()).toMatch(t.holy);
            const used = () => page.evaluate(() => (globalThis as unknown as { heard: { now: { voice?: { name: string } } } }).heard.now?.voice?.name);
            expect(await used()).toBe(second);
            await window.getByRole('button', { name: /Leader|guía/ }).click();
            expect(await voice.now()).toMatch(t.hail);
            expect(await used()).toBe(first);
            await page.goBack();
            await expect.poll(() => voice.now(), 'it stops when the window is closed').toBeNull();
            expect(await stored(page, 'rosary_settings')).toMatchObject({ prayerVoice: 'phone', voiceNames: { [language]: { leader: first, response: second } } });
            await page.locator('.settings-modal-v2').last().locator('.settings-close-button').click();
            await audioButton(page).click();
            await expect.poll(() => voice.now()).toMatch(t.hail);
            expect(await heard(page)).toEqual([]);
            // With the voice of the phone, a locked phone stops the prayer, as before
            await hide(page, true);
            await expect(audioButton(page)).toHaveAccessibleName(t.play);
        });
    });
}

test('"Keep screen on while praying" is on, and can be switched off during the prayer', async ({ page, context }) => {
    await startWithData(context, progressAt(12));
    await page.addInitScript(() => {
        const locks = { on: 0 };
        Object.assign(window, { locks });
        Object.defineProperty(navigator, 'wakeLock', {
            value: {
                request: () => {
                    locks.on++;
                    const lock = { released: false, release: () => { locks.on--; lock.released = true; return Promise.resolve(); } };
                    return Promise.resolve(lock);
                },
            },
        });
    });
    const on = () => page.evaluate(() => (window as unknown as { locks: { on: number } }).locks.on);
    await pray(page, 'en');
    expect(await on()).toBe(0);
    await audioButton(page).click();
    await expect.poll(on).toBe(1);
    await openSettingsWhilePraying(page);
    const keep = page.locator('.settings-modal-v2').last().getByRole('switch', { name: 'Keep screen on while praying' });
    await expect(keep).toBeChecked();
    await keep.evaluate((box: HTMLInputElement) => box.click());
    await expect.poll(on).toBe(0);
    expect((await stored(page, 'rosary_settings')).keepScreenOn).toBe(false);
    await keep.evaluate((box: HTMLInputElement) => box.click());
    await expect.poll(on).toBe(1);
    await page.locator('.settings-modal-v2').last().locator('.settings-close-button').click();
    await audioButton(page).click();
    await expect.poll(on).toBe(0);
});
