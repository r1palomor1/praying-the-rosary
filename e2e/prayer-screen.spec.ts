/** Phase 2.3: the header, the beads and the picture of the prayer screen. */
import type { Page } from '@playwright/test';
import { beadCount, chooseLayout, expect, nextButton, openOptions, progressAt, startWithData, stored, takeOverSpeech, test } from './app';

const KEY = 'rosary_prayer_progress_glorious';
const step = async (page: Page) => (await stored(page, KEY)).currentStepIndex;
const header = (page: Page) => page.locator('.prayer-header');
const audioButton = (page: Page) => page.locator('.nav-btn-audio');
const inLanguage = (language: string, more = {}) => ({ rosary_settings: JSON.stringify({ language, ...more }) });

/** The fourth Hail Mary of the second decade. */
const FOURTH = 21 + 1 + 4;

const open = async (page: Page, index: number, data: Record<string, string> = {}) => {
    await startWithData(page.context(), { ...progressAt(index), ...data });
    await page.goto('/#/prayer');
    await expect(header(page)).toBeVisible();
    await expect(page.locator('.mystery-art-painting.is-sharp')).toHaveCSS('opacity', '1');
};

/** From now on, what `read` finds is written down in every frame. */
async function writeDownEachFrame<Value>(page: Page, read: () => Value) {
    await page.evaluate((source) => {
        const look = new Function(`return (${source})()`);
        const frames: unknown[] = [];
        Object.assign(window, { frames_: frames });
        const note = () => {
            frames.push(look());
            requestAnimationFrame(note);
        };
        requestAnimationFrame(note);
    }, read.toString());
    return () => page.evaluate(() => (window as unknown as { frames_: unknown[] }).frames_.slice()) as Promise<Value[]>;
}

// ─── The header (T2.3.1) ───────────────────────────────────────────────────

const OPTIONS = {
    en: { back: 'Back', options: 'Prayer options', lines: [/^Continuous mode\s*Off$/, /^Prayer text\s*Shown$/, /^Highlighting\s*On$/], hidden: /^Prayer text\s*Hidden$/, layout: 'Layout', classic: 'Classic', speed: 'Playback speed', settings: /^All settings/, window: 'SETTINGS', title: 'The Ascension', place: '2nd Glorious Mystery · 29%' },
    es: { back: 'Volver', options: 'Opciones de oración', lines: [/^Modo continuo\s*Desactivado$/, /^Texto de la oración\s*Visible$/, /^Resaltado\s*Activado$/], hidden: /^Texto de la oración\s*Oculto$/, layout: 'Diseño', classic: 'Clásico', speed: 'Velocidad de reproducción', settings: /^Toda la configuración/, window: 'CONFIGURACIÓN', title: 'La Ascensión del Señor a los cielos', place: '2.º Misterio Glorioso · 29%' },
};

for (const language of ['en', 'es'] as const) {
    test(`${language}: everything is reached in two taps, with its name and how it is set`, async ({ page }) => {
        const t = OPTIONS[language];
        await open(page, FOURTH, inLanguage(language));
        await expect(header(page).getByRole('heading', { level: 1 })).toHaveText(t.title);
        await expect(header(page)).toContainText(t.place);
        await expect(header(page).getByRole('button')).toHaveCount(2);
        await expect(header(page).getByRole('button', { name: t.back })).toBeVisible();

        await header(page).getByRole('button', { name: t.options }).click();
        const sheet = page.getByRole('dialog', { name: t.options });
        for (const name of t.lines) await expect(sheet.getByRole('switch', { name })).toBeVisible();

        await sheet.getByRole('switch', { name: t.lines[1] }).click();
        await expect(sheet.getByRole('switch', { name: t.hidden })).not.toBeChecked();
        await expect(page.locator('.prayer-text')).toHaveCount(0);
        await expect(page.locator('.prayer-title'), 'the title stays').toBeVisible();
        await expect(page.locator('.prayer-fruit'), 'the fruit stays').toBeVisible();

        await sheet.getByRole('switch', { name: t.lines[2] }).click();
        expect(await page.evaluate(() => localStorage.getItem('rosary_highlight_preference'))).toBe('true');

        await sheet.getByRole('group', { name: t.layout }).getByRole('button', { name: t.classic }).click();
        await expect(page.locator('.classic-container')).toBeVisible();
        await sheet.getByRole('slider', { name: t.speed }).fill('1.1');
        await expect(sheet.getByText('110%')).toBeVisible();
        expect(await stored(page, 'rosary_settings')).toMatchObject({ mysteryLayout: 'classic', speechRate: 1.1, language });

        await sheet.getByRole('switch', { name: t.lines[0] }).click();
        await expect(audioButton(page)).toHaveAccessibleName(language === 'en' ? 'Stop' : 'Detener');
        await audioButton(page).evaluate((button: HTMLElement) => button.click());

        await sheet.getByRole('button', { name: t.settings }).click();
        await expect(page.getByRole('dialog', { name: t.window })).toBeVisible();
        await expect(sheet).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        await expect(page).toHaveURL(/#\/prayer$/);
        await header(page).getByRole('button', { name: t.back }).click();
        await expect(page).toHaveURL(/#\/home$/);
    });
}

test('the Litany is always shown, so there its text cannot be hidden', async ({ page }) => {
    await open(page, 87);
    await openOptions(page);
    await expect(page.locator('.prayer-options').getByRole('switch')).toHaveCount(2);
});

const opacity = (page: Page) => header(page).locator('.prayer-header-place').evaluate((element) => Number(getComputedStyle(element).opacity));

test('while the voice prays, the header rests after 6 seconds, and comes back at a touch or a key', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 12);
    await page.clock.runFor(10_000);
    expect(await opacity(page), 'not without the voice').toBe(1);

    await takeOverSpeech(page);
    await audioButton(page).click();
    await page.clock.runFor(5_000);
    expect(await opacity(page)).toBe(1);
    await page.clock.runFor(1_500);
    await expect.poll(() => opacity(page)).toBe(0.4);
    // Someone with a screen reader still finds everything
    await expect(header(page).getByRole('heading', { level: 1 })).toHaveText('The Resurrection');
    await expect(header(page).getByRole('button', { name: 'Prayer options' })).toBeEnabled();

    await page.mouse.move(180, 300);
    await expect.poll(() => opacity(page)).toBe(1);
    await page.clock.runFor(6_500);
    await expect.poll(() => opacity(page)).toBe(0.4);
    await page.keyboard.press('Tab');
    await expect.poll(() => opacity(page)).toBe(1);

    // The keyboard is on one of its buttons: it stays
    await header(page).getByRole('button', { name: 'Prayer options' }).focus();
    await page.keyboard.press('Shift');
    expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(true);
    await page.clock.runFor(30_000);
    expect(await opacity(page)).toBe(1);

    // And while a window is open
    await page.keyboard.press('Enter');
    await expect(page.locator('.prayer-options')).toBeVisible();
    await page.clock.runFor(30_000);
    expect(await opacity(page)).toBe(1);
    await page.keyboard.press('Escape');
    await audioButton(page).click();
    await page.clock.runFor(30_000);
    expect(await opacity(page), 'the voice was stopped').toBe(1);
});

test('the header rests and returns in one calm movement, and nothing else moves with it', async ({ page }) => {
    await open(page, 12);
    await takeOverSpeech(page);
    await audioButton(page).click();
    await page.waitForTimeout(500);
    const frames = await writeDownEachFrame(page, () => {
        const place = document.querySelector('.prayer-header-place')!;
        const words = document.querySelector('.prayer-words')!.getBoundingClientRect();
        return { opacity: Number(getComputedStyle(place).opacity), header: document.querySelector('.prayer-header')!.getBoundingClientRect().height, words: words.top };
    });
    await page.clock.runFor(6_000);
    await expect.poll(() => opacity(page)).toBeCloseTo(0.4);
    const down = await frames();
    await page.mouse.move(180, 300);
    await expect.poll(() => opacity(page)).toBe(1);
    const up = (await frames()).slice(down.length);
    for (const [i, { opacity: now }] of down.entries()) if (i) expect(now).toBeLessThanOrEqual(down[i - 1].opacity);
    for (const [i, { opacity: now }] of up.entries()) if (i) expect(now).toBeGreaterThanOrEqual(up[i - 1].opacity);
    expect(new Set([...down, ...up].map(({ opacity: now }) => now)).size, 'it does not jump').toBeGreaterThan(10);
    expect(new Set([...down, ...up].map(({ header: height, words }) => `${height}/${words}`)).size).toBe(1);
});

// ─── The beads (T2.3.2) ────────────────────────────────────────────────────

for (const language of ['en', 'es'] as const) {
    for (const mysteryLayout of ['cinematic', 'classic'] as const) {
        test(`${language}, ${mysteryLayout}: the beads say where the prayer is, and lead there`, async ({ page }) => {
            const t = {
                en: { group: 'Hail Mary 4 of 10, second decade', bead: 'Hail Mary 7', father: 'Our Father', glory: 'Glory Be', fourth: '4th Glorious Mystery: The Assumption', third: /^3rd Glorious Mystery: /, first: /^1st Glorious Mystery: /, question: 'Skip prayers?', skipped: 'You would skip 17 prayers.', stay: 'Stay here', go: 'Go there' },
                es: { group: 'Ave María 4 de 10, segunda decena', bead: 'Ave María 7', father: 'Padre Nuestro', glory: 'Gloria', fourth: /^4\.º Misterio Glorioso: La Asunción/, third: /^3\.er Misterio Glorioso: /, first: /^1\.er Misterio Glorioso: /, question: '¿Saltar oraciones?', skipped: 'Se saltarían 17 oraciones.', stay: 'Quedarme aquí', go: 'Ir allí' },
            }[language];
            await open(page, FOURTH, inLanguage(language, { mysteryLayout }));
            const beads = page.getByRole('group', { name: t.group });
            await expect(beads).toBeVisible();
            await expect(beadCount(page)).toHaveText(language === 'en' ? 'Hail Mary 4 of 10' : 'Ave María 4 de 10');
            await expect(page.locator('.bead.is-prayed')).toHaveCount(4);
            await expect(page.locator('.bead.is-now')).toHaveCount(1);
            await expect(page.locator('.bead-decade.is-prayed')).toHaveCount(1);
            const small = await page.locator('.bead-button, .bead-decade').evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().width < 44 || one.getBoundingClientRect().height < 44).length);
            expect(small, 'each is large enough for a finger').toBe(0);

            // A tap stops the audio, as Next does
            await takeOverSpeech(page);
            await audioButton(page).click();
            await page.getByRole('button', { name: t.bead, exact: true }).click();
            await expect.poll(() => step(page)).toBe(FOURTH + 3);
            await expect(audioButton(page)).toHaveAccessibleName(language === 'en' ? 'Play' : 'Reproducir');
            await page.getByRole('button', { name: t.father, exact: true }).click();
            await expect.poll(() => step(page)).toBe(22);
            await page.getByRole('button', { name: t.glory, exact: true }).click();
            await expect.poll(() => step(page)).toBe(33);

            // Another decade: only asked when prayers would be skipped
            await page.locator('.bead-decade').nth(3).click();
            const question = page.getByRole('dialog', { name: t.question });
            await expect(question).toContainText(t.skipped);
            await question.getByRole('button', { name: t.stay }).click();
            await expect(question).toHaveCount(0);
            expect(await step(page)).toBe(33);
            await page.getByRole('button', { name: t.fourth }).click();
            await question.getByRole('button', { name: t.go }).click();
            await expect.poll(() => step(page)).toBe(51);
            await page.getByRole('button', { name: t.first }).click();
            await expect.poll(() => step(page)).toBe(6);
            await expect(page.locator('dialog[open]')).toHaveCount(0);
        });
    }
}

test('from the last prayer of a decade, the next one opens without a question', async ({ page }) => {
    await open(page, 35);
    await page.locator('.bead-decade').nth(2).click();
    await expect.poll(() => step(page)).toBe(36);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('the string follows the prayer in one calm movement, and the rest stands still', async ({ page }) => {
    await open(page, 10);
    await expect(beadCount(page)).toHaveText('Hail Mary 3 of 10');
    const frames = await writeDownEachFrame(page, () => ({
        string: document.querySelector('.bead-string-room')!.scrollLeft,
        beads: document.querySelector('.bead-string')!.getBoundingClientRect().top,
        page: document.documentElement.scrollLeft + document.documentElement.scrollTop,
        width: document.documentElement.scrollWidth,
    }));
    await nextButton(page).click();
    await nextButton(page).click();
    await expect(beadCount(page)).toHaveText('Hail Mary 5 of 10');
    await page.waitForTimeout(700);
    const all = await frames();
    for (const [i, frame] of all.entries()) {
        if (i) expect(frame.string).toBeGreaterThanOrEqual(all[i - 1].string);
        expect([frame.beads, frame.page, frame.width]).toEqual([all[0].beads, 0, 375]);
    }
    expect(all[all.length - 1].string).toBeGreaterThan(all[0].string + 60);
    // The present bead stands in the middle
    const middle = await page.locator('.bead.is-now .bead-edge').evaluate((bead) => bead.getBoundingClientRect().x + bead.getBoundingClientRect().width / 2);
    expect(Math.abs(middle - 187.5)).toBeLessThan(2);
});

// ─── The picture (T2.3.4) ──────────────────────────────────────────────────

test('the picture is described in the chosen language, and the file that fits is loaded', async ({ page }) => {
    const files: string[] = [];
    page.on('request', (request) => { if (request.url().includes('/images/mysteries/')) files.push(request.url().split('/').pop()!); });
    await open(page, 12, inLanguage('es'));
    await expect(page.getByRole('img', { name: /^Vitral: Jesús resucitado/ })).toBeVisible();
    // The small one for the blurred copy, and for this small screen the middle one. Never the same one twice.
    expect(files.sort()).toEqual(['resurrection-md.webp', 'resurrection-sm.webp']);
    await chooseLayout(page, 'classic');
    await expect(page.locator('.classic-container .mystery-art-painting.is-sharp')).toHaveCount(1);
    expect(new Set(files).size).toBe(2);
});

for (const mysteryLayout of ['cinematic', 'classic']) {
    test(`${mysteryLayout}: the next picture appears over the present one, without a dark moment`, async ({ page }) => {
        await open(page, 20, inLanguage('en', { mysteryLayout }));
        const frames = await writeDownEachFrame(page, () => [...document.querySelectorAll('.mystery-art-painting')].map((painting) => Number(getComputedStyle(painting).opacity)));
        await nextButton(page).click();
        await expect(page.getByRole('img', { name: /Jesus rises to heaven/ })).toBeVisible();
        await expect.poll(() => page.locator('.mystery-art-painting').count()).toBe(2);
        await expect.poll(() => page.locator('.mystery-art-painting').count()).toBe(1);
        const all = await frames();
        for (const paintings of all) expect(paintings[0], 'the one below is always whole').toBe(1);
        const appearing = all.filter(({ length }) => length === 2).map(([, one]) => one);
        for (const [i, now] of appearing.entries()) if (i) expect(now).toBeGreaterThanOrEqual(appearing[i - 1]);
        expect(appearing.filter((one) => one > 0 && one < 1).length, 'it fades').toBeGreaterThan(10);
        expect(appearing[appearing.length - 1], 'it is whole before the old one goes').toBe(1);
    });
}

const size = (page: Page) => page.locator('.mystery-art-frame > span').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a);

test('the picture comes closer very slowly while the voice prays, and waits while it is silent', async ({ page }) => {
    await open(page, 12);
    await page.waitForTimeout(400);
    expect(await size(page)).toBe(1);
    await takeOverSpeech(page);
    await audioButton(page).click();
    const frames = await writeDownEachFrame(page, () => new DOMMatrix(getComputedStyle(document.querySelector('.mystery-art-frame > span')!).transform).a);
    await page.waitForTimeout(1500);
    await audioButton(page).click();
    await page.waitForTimeout(100);
    const all = await frames();
    for (const [i, now] of all.entries()) if (i) {
        expect(now).toBeGreaterThanOrEqual(all[i - 1]);
        expect(now - all[i - 1], 'nobody sees it move').toBeLessThan(0.001);
    }
    const stopped = await size(page);
    expect(stopped).toBeGreaterThan(1.0005);
    expect(stopped).toBeLessThan(1.003);
    await page.waitForTimeout(400);
    expect(await size(page), 'it does not jump back').toBe(stopped);
});

test('with reduced motion nothing on the prayer screen moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 12);
    await takeOverSpeech(page);
    await audioButton(page).click();
    await nextButton(page).click();
    await page.locator('.bead-decade').first().click();
    await audioButton(page).click();
    await page.clock.runFor(7_000);
    const moving = await page.evaluate(() => {
        const found = document.getAnimations().filter((one) => one.playState === 'running').map((one) => {
            const { target } = one.effect as KeyframeEffect;
            return `${(one as CSSAnimation).animationName ?? (one as CSSTransition).transitionProperty} of ${target?.className?.toString()}`;
        });
        return found.filter((one) => !/toast/.test(one));
    });
    expect(moving).toEqual([]);
    // The announced mystery fills the screen, and names itself
    await expect(page.locator('.mystery-interlude')).toBeVisible();
    expect(await opacity(page)).toBe(0);
    await nextButton(page).click();
    await audioButton(page).click();
    await expect(page.locator('.mystery-interlude')).toHaveCount(0);
    await page.clock.runFor(7_000);
    expect(await opacity(page), 'the header still rests, at once').toBe(0.4);
});
