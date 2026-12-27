/** T2.3.4: every word of the prayer screen can be read on every picture. The words are made invisible, and the brightest point behind each of them is measured. */
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { expect, startWithData, takeOverSpeech, test } from './app';

const DAYS = { glorious: '2026-12-23', luminous: '2026-12-24', sorrowful: '2026-12-25', joyful: '2026-12-26' };
const WORDS = '.prayer-header small, .prayer-header h1, .prayer-title, .prayer-fruit span, .prayer-text, .bead-string-count, .litany-reminder, .litany-call-new, .litany-response-new, .intention-list h3, .intention-list li span, .intention-list .ui-button';
const INTENTIONS = JSON.stringify([0, 1, 2, 3, 4, 5].map((decade) => ({ id: `${decade}00-a`, text: 'Por María, que empieza su tratamiento el lunes', addedOn: '2026-12-20', state: 'active', changedAt: 1, ...(decade && { decade }) })));
/** While a mystery is announced, the prayer lies below it. */
const MYSTERY = '.mystery-interlude-number, .mystery-interlude-heading, .mystery-interlude .prayer-title, .mystery-interlude .prayer-fruit, .mystery-interlude .prayer-text, .mystery-interlude .intention-list h3, .mystery-interlude .intention-list li span';

const light = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: number[] | Uint8Array) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);

/** Everything that can be read now, with the lowest contrast found behind it. */
async function lowestContrast(page: Page, chosen = WORDS) {
    const lines = await page.evaluate((words) => {
        // The last one lies on top
        const room = [...document.querySelectorAll('.cinematic-content')].at(-1)!.getBoundingClientRect();
        return [...document.querySelectorAll(words)].flatMap((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const isInRoom = !!element.closest('.cinematic-content');
            return [...range.getClientRects()].map((box) => ({
                what: `${element.className || element.tagName} "${element.textContent!.slice(0, 20)}"`,
                color: getComputedStyle(element).color.match(/[\d.]+/g)!.map(Number),
                left: Math.max(0, Math.ceil(box.left)), right: Math.min(innerWidth, Math.floor(box.right)),
                top: Math.ceil(Math.max(box.top, isInRoom ? room.top : 0)), bottom: Math.floor(Math.min(box.bottom, isInRoom ? room.bottom : innerHeight)),
            })).filter(({ left, right, top, bottom }) => right - left > 2 && bottom - top > 2);
        });
    }, chosen);
    const invisible = await page.addStyleTag({ content: `:is(${chosen}) { color: transparent !important; } :is(${chosen}) * { color: transparent !important; }` });
    const { data, info } = await sharp(await page.screenshot({ scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await invisible.evaluate((element) => (element as Element).remove());
    let worst = { contrast: 99, what: 'nothing' };
    for (const { what, color, left, right, top, bottom } of lines) {
        let brightest = 0;
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) brightest = Math.max(brightest, luminance(data.subarray((y * info.width + x) * 3)));
        const contrast = (luminance(color) + 0.05) / (brightest + 0.05);
        if (contrast < worst.contrast) worst = { contrast, what };
    }
    expect(lines.length).toBeGreaterThan(3);
    return worst;
}

const isDrawn = (page: Page) => page.evaluate(async () => {
    const images = [...document.querySelectorAll<HTMLImageElement>('.mystery-art img')];
    await Promise.all(images.map((image) => image.decode()));
    return images.length === 2 && getComputedStyle(document.querySelector('.mystery-art-painting')!).opacity === '1' && !!document.querySelector('.mystery-art-painting.is-sharp');
});

for (const [width, height] of [[375, 812], [1280, 800]]) {
    for (const [mysteryType, date] of Object.entries(DAYS)) {
        test(`${mysteryType}, ${width}x${height}: at least 4.5 to 1 on every picture, at three text sizes`, async ({ page, context }) => {
            await page.setViewportSize({ width, height });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.clock.setSystemTime(`${date}T10:00:00-06:00`);
            await startWithData(context, { rosary_settings: JSON.stringify({ language: 'es', mysteryLayout: 'cinematic' }), rosary_intentions_v1: INTENTIONS });
            // The fifth Hail Mary of each decade. With the last mysteries, also a prayer before and two after them.
            const steps = [11, 26, 41, 56, 71, ...(mysteryType === 'glorious' ? [3, 5, 83, 87] : [])];
            await page.goto('/');
            const found: Record<string, unknown> = {};
            for (const step of steps) {
                await page.evaluate(([type, day, index]) => localStorage.setItem(`rosary_prayer_progress_${type}`, JSON.stringify({ mysteryType: type, currentStepIndex: Number(index), date: day, language: 'es' })), [mysteryType, date, String(step)]);
                await page.goto(`/?${step}#/prayer`);
                await expect.poll(() => isDrawn(page).catch(() => false)).toBe(true);
                for (const size of ['normal', 'large', 'xl']) {
                    await page.evaluate((name) => document.documentElement.setAttribute('data-font-size', name), size);
                    const { contrast, what } = await lowestContrast(page);
                    if (contrast < 4.5) found[`step ${step}, ${size}`] = `${contrast.toFixed(2)} ${what}`;
                }
            }
            expect(found).toEqual({});
        });

        test(`${mysteryType}, ${width}x${height}: also while the mysteries are announced`, async ({ page, context }) => {
            await page.setViewportSize({ width, height });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.clock.setSystemTime(`${date}T10:00:00-06:00`);
            await startWithData(context, { rosary_settings: JSON.stringify({ language: 'es', mysteryLayout: 'cinematic', announcement: 'full' }), rosary_intentions_v1: INTENTIONS });
            await page.goto('/');
            const found: Record<string, unknown> = {};
            for (const step of [6, 21, 36, 51, 66]) {
                await page.evaluate(([type, day, index]) => localStorage.setItem(`rosary_prayer_progress_${type}`, JSON.stringify({ mysteryType: type, currentStepIndex: Number(index), date: day, language: 'es' })), [mysteryType, date, String(step)]);
                await page.goto(`/?${step}#/prayer`);
                await expect(page.locator('.prayer-title').first()).toBeVisible();
                await takeOverSpeech(page);
                await page.locator('.nav-btn-audio').click();
                await expect(page.locator('.mystery-interlude.is-shown .mystery-art-painting.is-sharp')).toHaveCount(1);
                // The message that the voice has begun goes away first
                await page.clock.runFor(5_000);
                await expect(page.getByText('Modo continuo activado')).toHaveCount(0);
                for (const size of ['normal', 'large', 'xl']) {
                    await page.evaluate((name) => document.documentElement.setAttribute('data-font-size', name), size);
                    // The header grows with the letters, and the words then begin below it
                    await expect.poll(() => page.evaluate(() => document.querySelector('.mystery-interlude-number')!.getBoundingClientRect().top
                        - document.querySelector('.prayer-header')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
                    const { contrast, what } = await lowestContrast(page, MYSTERY);
                    if (contrast < 4.5) found[`step ${step}, ${size}`] = `${contrast.toFixed(2)} ${what}`;
                }
            }
            expect(found).toEqual({});
        });
    }
}
