/** T2.3.5: the announced mystery fills the screen, and a silence for meditation may follow it. */
import type { Page } from '@playwright/test';
import { clips, heard, listenToClips } from './clips';
import { expect, nextButton, openSettingsWhilePraying, progressAt, startWithData, stored, takeOverSpeech, test } from './app';

const FIRST = 6;
const SECOND = 21;
const step = async (page: Page) => (await stored(page, 'rosary_prayer_progress_glorious')).currentStepIndex;
const interlude = (page: Page) => page.locator('.mystery-interlude');
/** What lies below a window or an announced mystery is `inert`: it cannot be reached, and is not read aloud. */
const headings = (page: Page) => page.locator('h2:not([inert] *)');
const audioButton = (page: Page) => page.locator('.nav-btn-audio');

const open = async (page: Page, index: number, settings: object = {}) => {
    await startWithData(page.context(), { ...progressAt(index), rosary_settings: JSON.stringify({ language: 'en', ...settings }) });
    await page.goto('/#/prayer');
    await expect(page.locator('.prayer-header')).toBeVisible();
};

const WORDS = {
    en: {
        number: '2nd Glorious Mystery', title: 'The Ascension', fruit: 'Fruit: Hope', reference: 'Acts 1:9-11', saysFruit: /^Fruit of/, father: /^Our Father/, stop: 'Stop', play: 'Play',
        setting: /^Silence for meditation\s*Off$/, choices: ['Off', '15 seconds', '30 seconds', '60 seconds'], chosen: /^Silence for meditation\s*30 seconds$/, left: /^(30|29) seconds left$/, later: /^(26|25|24) seconds left$/, skip: 'Skip',
    },
    es: {
        number: '2.º Misterio Glorioso', title: 'La Ascensión del Señor a los cielos', fruit: 'Fruto: Esperanza', reference: 'Hechos 1:9-11', saysFruit: /^Fruto del/, father: /^Padre nuestro/i, stop: 'Detener', play: 'Reproducir',
        setting: /^Silencio para meditar\s*Sin silencio$/, choices: ['Sin silencio', '15 segundos', '30 segundos', '60 segundos'], chosen: /^Silencio para meditar\s*30 segundos$/, left: /^Quedan (30|29) segundos$/, later: /^Quedan (26|25|24) segundos$/, skip: 'Saltar',
    },
};

for (const language of ['en', 'es'] as const) {
    const t = WORDS[language];
    for (const mysteryLayout of ['cinematic', 'classic'] as const) {
        test(`${language}, ${mysteryLayout}: the mystery fills the screen while it is announced, and then the Our Father follows at once`, async ({ page }) => {
            await open(page, SECOND - 1, { language, mysteryLayout });
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect.poll(voice.now).not.toBeNull();
            await expect(interlude(page)).toHaveCount(0);
            await voice.finishUntil(/Ascensi[oó]n/);

            const mystery = page.getByRole('region', { name: t.number });
            await expect(mystery.getByRole('heading', { level: 2 })).toHaveText(t.title);
            await expect(mystery).toContainText(t.fruit);
            await expect(mystery.getByRole('heading', { level: 3 })).toHaveText(t.reference);
            await expect(mystery.getByRole('img')).toBeVisible();
            const [box, screen] = [(await interlude(page).boundingBox())!, page.viewportSize()!];
            expect(box).toMatchObject({ x: 0, y: 0, ...screen });
            // The prayer below it is not read a second time, but everything can still be reached
            await expect(headings(page)).toHaveCount(1);
            await expect(audioButton(page)).toBeInViewport({ ratio: 1 });
            await expect(page.locator('.prayer-header').getByRole('button').last()).toBeEnabled();
            await expect(interlude(page).locator('button')).toHaveCount(0);

            // Someone who reads along sees the words that are said
            await voice.finish();
            await voice.finish();
            await expect(page.locator('.highlighted-sentence').first()).toBeInViewport({ ratio: 1 });
            await expect(interlude(page).locator('.highlighted-sentence')).not.toHaveCount(0);
            await expect(page.locator('[inert] .highlighted-sentence')).toHaveCount(0);

            await voice.finishUntil(t.saysFruit);
            await expect(interlude(page)).toHaveCSS('opacity', '1');
            await voice.finish();
            await expect.poll(voice.now).toMatch(t.father);
            expect(await step(page)).toBe(SECOND + 1);
            await expect(interlude(page)).toHaveCount(0);
        });
    }

    test(`${language}: the silence is off at first; when it is set, it counts down, can be skipped, and the voice goes on`, async ({ page }) => {
        await open(page, FIRST, { language, announcement: 'short' });
        await openSettingsWhilePraying(page);
        await page.getByRole('button', { name: t.setting }).click();
        const choices = page.locator('.settings-picker-option');
        await expect(choices).toHaveCount(4);
        for (const [i, name] of t.choices.entries()) await expect(choices.nth(i)).toContainText(name);
        await expect(choices.first()).toHaveAttribute('aria-pressed', 'true');
        await choices.nth(2).click();
        await expect(page.getByRole('button', { name: t.chosen })).toBeVisible();
        expect((await stored(page, 'rosary_settings')).meditationSilence).toBe(30);
        await page.goBack();
        await expect(page.locator('dialog[open]')).toHaveCount(0);

        const voice = await takeOverSpeech(page);
        await audioButton(page).click();
        await expect.poll(voice.now).not.toBeNull();
        const skip = page.getByRole('button', { name: t.skip });
        await expect(page.locator('.mystery-interlude-silence[inert]'), 'not before the silence').toHaveCount(1);
        await expect(page.locator('.mystery-interlude-silence')).toHaveCSS('opacity', '0');
        await voice.finishUntil(t.saysFruit);
        await voice.finish();
        expect(await voice.now()).toBeNull();
        await expect(page.getByRole('img', { name: t.left })).toBeVisible();
        await page.clock.runFor(4_000);
        await expect(page.getByRole('img', { name: t.later })).toBeVisible();
        expect(await step(page)).toBe(FIRST);
        await expect(audioButton(page)).toHaveAccessibleName(t.stop);

        await skip.click();
        await expect.poll(voice.now).toMatch(t.father);
        expect(await step(page)).toBe(FIRST + 1);
        expect(await voice.atOnce()).toBe(0);

        // The next time it ends by itself
        await page.getByRole('button', { name: new RegExp(t.title.slice(0, 8)) }).click();
        const question = page.locator('dialog[open]');
        await question.getByRole('button').last().click();
        await audioButton(page).click();
        await expect.poll(voice.now).not.toBeNull();
        await voice.finishUntil(t.saysFruit);
        await voice.finish();
        await page.clock.runFor(27_000);
        expect(await voice.now()).toBeNull();
        await page.clock.runFor(4_000);
        await expect.poll(voice.now).toMatch(t.father);
    });

    test.describe('with sound', () => {
        test.use({ recordings: true });
        test(`${language}: with the phone locked the recordings respect the silence, and go on after it`, async ({ page }) => {
            await page.addInitScript(listenToClips, 'with sound');
            await open(page, FIRST, { language, announcement: 'short', meditationSilence: 15, speechRate: 1.5 });
            const voice = await takeOverSpeech(page);
            await audioButton(page).click();
            await expect.poll(async () => (await heard(page)).length).toBeGreaterThan(0);
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: true });
                Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            await expect(page.locator('.mystery-interlude-silence.has-begun')).toBeAttached({ timeout: 20_000 });
            // Two sounds that cannot be heard: the silence itself, and the one under the whole Rosary
            const playing = () => page.evaluate(() => (window as unknown as { elements: HTMLMediaElement[] }).elements.filter(({ paused }) => !paused).length);
            await expect.poll(playing).toBe(2);
            expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing');
            await expect.poll(() => step(page), { timeout: 20_000 }).toBe(FIRST + 1);
            await expect.poll(async () => clips(language).get((await heard(page)).at(-1)!.id)!.text).toMatch(t.father);
            const all = await heard(page);
            const [before, after] = all.slice(-2);
            const lasted = (after.at - before.at) / 1000 - clips(language).get(before.id)!.seconds / before.speed;
            expect(lasted).toBeGreaterThan(14.5);
            expect(lasted).toBeLessThan(18);
            expect(await voice.said()).toEqual([]);
        });
    });
}

test('it appears and goes away in one calm movement, and the picture of the full-screen layout stands still', async ({ page }) => {
    await open(page, FIRST, { announcement: 'short' });
    const voice = await takeOverSpeech(page);
    await expect(page.locator('.mystery-art-painting.is-sharp')).toHaveCSS('opacity', '1');
    await page.evaluate(() => {
        const frames: { opacity: number; words: number; pictures: number[] }[] = [];
        Object.assign(window, { frames_: frames });
        const note = () => {
            const mystery = document.querySelector('.mystery-interlude');
            if (mystery) {
                frames.push({
                    opacity: Number(getComputedStyle(mystery).opacity), words: mystery.querySelector('.prayer-title')!.getBoundingClientRect().top,
                    pictures: [...document.querySelectorAll('.mystery-art-frame')].map((picture) => Math.round(picture.getBoundingClientRect().top)),
                });
            }
            requestAnimationFrame(note);
        };
        requestAnimationFrame(note);
    });
    await audioButton(page).click();
    await expect(interlude(page)).toHaveCSS('opacity', '1');
    const frames = () => page.evaluate(() => (window as unknown as { frames_: { opacity: number; words: number; pictures: number[] }[] }).frames_);
    const appearing = await frames();
    await voice.finishUntil(/^Fruit/);
    const before = (await frames()).length;
    await voice.finish();
    await expect(interlude(page)).toHaveCount(0);
    const all = await frames();
    const leaving = all.slice(before);
    for (const [i, { opacity }] of appearing.entries()) if (i) expect(opacity).toBeGreaterThanOrEqual(appearing[i - 1].opacity);
    for (const [i, { opacity }] of leaving.entries()) if (i) expect(opacity).toBeLessThanOrEqual(leaving[i - 1].opacity);
    for (const part of [appearing, leaving]) expect(part.filter(({ opacity }) => opacity > 0 && opacity < 1).length, 'it fades').toBeGreaterThan(10);
    expect(leaving[leaving.length - 1].opacity, 'it is gone before it is taken away').toBeLessThan(0.02);
    expect(new Set(all.map(({ words }) => words)).size, 'the words stand still').toBe(1);
    for (const { pictures: [below, above] } of all) expect(Math.abs(below - above)).toBeLessThanOrEqual(1);
});

test('stopped, the prayer screen is back; a swipe or Next leads to the Our Father, silent', async ({ page }) => {
    await open(page, FIRST, { meditationSilence: 60, announcement: 'short' });
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect(interlude(page)).toHaveCSS('opacity', '1');
    await audioButton(page).click();
    await expect(interlude(page)).toHaveCount(0);
    await expect(headings(page)).toHaveCount(1);
    expect(await step(page)).toBe(FIRST);

    // Stopped in the silence: it goes on with the last words, and the silence begins again
    await audioButton(page).click();
    await voice.finishUntil(/^Fruit/);
    await voice.finish();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await audioButton(page).click();
    await page.clock.runFor(70_000);
    expect(await step(page)).toBe(FIRST);
    await audioButton(page).click();
    await expect.poll(voice.now).toMatch(/^Fruit/);
    await voice.finish();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await nextButton(page).click();
    await expect(audioButton(page)).toHaveAccessibleName('Play');
    await page.clock.runFor(70_000);
    expect(await step(page)).toBe(FIRST + 1);
    expect(await voice.now()).toBeNull();
});

test('with the keyboard, Skip leads on to the button of the voice', async ({ page }) => {
    await open(page, FIRST, { meditationSilence: 60, announcement: 'short' });
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await voice.finishUntil(/^Fruit/);
    await voice.finish();
    const skip = page.getByRole('button', { name: 'Skip' });
    await expect(skip).toBeVisible();
    await page.keyboard.press('Tab');
    await skip.focus();
    await page.keyboard.press('Enter');
    await expect.poll(voice.now).toMatch(/^Our Father/);
    await expect(audioButton(page)).toBeFocused();
});

test('with reduced motion it is there at once, and gone at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, FIRST, { announcement: 'short' });
    const voice = await takeOverSpeech(page);
    await audioButton(page).click();
    await expect(page.locator('.mystery-interlude.is-shown')).toHaveCSS('opacity', '1');
    expect(await page.evaluate(() => document.getAnimations().map((one) => ((one.effect as KeyframeEffect).target as Element).className).filter((name) => /mystery-|cinematic|prayer/.test(String(name))))).toEqual([]);
    await voice.finishUntil(/^Fruit/);
    await voice.finish();
    if (await interlude(page).count()) await expect(interlude(page)).toHaveCSS('opacity', '0');
});
