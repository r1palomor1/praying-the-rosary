/** Phase 4.6: the voices of the app for the Bible, the readings and the answers. The real voices speak here, without being heard. */
import type { Page } from '@playwright/test';
import { expect, inventBible, listenToBible, settingsWindow, startWithData, stored, test } from './app';

const WORDS = {
    en: {
        voices: /^Voices/, bible: 'BIBLE', woman: /^Kristin/, man: /^John/, phone: /^Voice of this device/, listen: 'Listen: Kristin', download: /^Download \d+\sMB: Kristin$/, downloadMan: /^Download \d+\sMB: John$/,
        here: 'On this device. It also works without internet.', until: 'Until then, the voice of this device reads.', remove: 'Remove: Kristin', sure: 'Tap again to remove: Kristin', removeMan: 'Remove: John', close: 'Close', stop: 'Stop',
    },
    es: {
        voices: /^Voces/, bible: 'BIBLIA', woman: /^Claude/, man: /^Davefx/, phone: /^Voz de este dispositivo/, listen: 'Escuchar: Claude', download: /^Descargar \d+\sMB: Claude$/, downloadMan: /^Descargar \d+\sMB: Davefx$/,
        here: 'En este dispositivo. También funciona sin internet.', until: 'Hasta entonces lee la voz de este dispositivo.', remove: 'Eliminar: Claude', sure: 'Toca otra vez para eliminar: Claude', removeMan: 'Eliminar: Davefx', close: 'Cerrar', stop: 'Detener',
    },
};
type Language = keyof typeof WORDS;

interface Heard {
    /** Each sound that was played, how long it is, and how loud. */
    sounds: { seconds: number; loudest: number }[];
    phone: string[];
}

/** Every sound ends at once, so a chapter does not take minutes. What the voice of the phone says is written down too. */
function hearVoices() {
    const heard: Heard = { sounds: [], phone: [] };
    Object.assign(window, { heard });
    const made = new Map<string, Blob>();
    const { createObjectURL } = URL;
    URL.createObjectURL = (object: Blob) => {
        const address = createObjectURL.call(URL, object);
        made.set(address, object);
        return address;
    };
    HTMLMediaElement.prototype.play = function () {
        const sound = made.get(this.src);
        // The silence below is played too, again and again
        if (!sound || this.loop) return Promise.resolve();
        void sound.arrayBuffer().then((file) => {
            const isSpeech = new DataView(file).getUint16(34, true) === 16;
            if (isSpeech) {
                const samples = new Int16Array(file, 44);
                heard.sounds.push({ seconds: samples.length / new DataView(file).getUint32(24, true), loudest: samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0) / 32768 });
            }
            this.dispatchEvent(new Event('ended'));
        });
        return Promise.resolve();
    };
    const { speak } = window.speechSynthesis;
    window.speechSynthesis.speak = (utterance) => {
        if (utterance.text.trim()) heard.phone.push(utterance.text);
        speak.call(window.speechSynthesis, utterance);
    };
}
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: Heard }).heard);

async function openVoices(page: Page, t: (typeof WORDS)[Language]) {
    await page.getByRole('button', { name: /^(Settings|Configuración|Ajustes)$/ }).first().click();
    await settingsWindow(page).getByRole('button', { name: t.voices }).click();
}

for (const language of ['en', 'es'] as const) {
    test(`a voice is chosen, heard, downloaded, reads the Bible, and is removed, ${language}`, async ({ page, context }) => {
        const t = WORDS[language];
        const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
        await startWithData(context, { rosary_settings: JSON.stringify({ language }) });
        // Long enough to look at it while it is read
        await inventBible(context, { 'GEN 1': Array.from({ length: 60 }, () => language === 'es' ? 'El sol brilla sobre las casas blancas del pueblo.' : 'The sun shines on the white houses of the village.') });
        await context.addInitScript(hearVoices);
        const large: string[] = [];
        page.on('request', (request) => { if (/voices\/v1\/.*(bin|wasm|english\.json)$/.test(request.url())) large.push(request.url()); });
        const samples: string[] = [];
        page.on('requestfinished', (request) => { if (request.url().endsWith('.m4a')) samples.push(request.url()); });
        await page.goto('/');

        await openVoices(page, t);
        await expect(page.getByRole('radio', { name: t.phone })).toBeChecked();
        await page.getByRole('radio', { name: t.woman }).check();
        await expect(page.getByText(t.until)).toBeVisible();
        await button(t.listen).click();
        await expect.poll(() => samples).toEqual([expect.stringMatching(language === 'en' ? /kristin\/sample/ : /claude\/sample/)]);
        expect(large, 'nothing large is loaded without being asked for').toEqual([]);

        await button(t.download).click();
        await expect(page.getByText(t.here)).toBeVisible({ timeout: 30_000 });
        expect(await stored(page, 'rosary_settings')).toMatchObject({ readingVoices: { [language]: 'female' } });

        // The other one needs less, because they share a part
        await page.getByRole('radio', { name: t.man }).check();
        await expect(button(t.downloadMan)).toHaveText(/ 33\sMB$/);
        await page.getByRole('radio', { name: t.woman }).check();
        const loaded = large.length;
        await button(t.close).last().click();
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toHaveCount(0);

        // Nothing may come from the internet now
        await context.route(/\/voices\/v1\//, (route) => route.abort());
        await page.locator('button.prayer-card', { hasText: t.bible }).click();
        await listenToBible(page).click();
        await expect.poll(async () => (await heard(page)).sounds.length, { timeout: 25_000 }).toBeGreaterThan(5);
        // A phone that is locked shows the chapter, and the voice goes on
        expect(await page.evaluate(() => {
            const { title, artist } = navigator.mediaSession.metadata ?? {};
            return [title, artist, navigator.mediaSession.playbackState];
        })).toEqual([expect.stringMatching(/^G[eé]n/), expect.stringMatching(/^(Day|Día) \d+$/), 'playing']);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        const before = (await heard(page)).sounds.length;
        await expect.poll(async () => (await heard(page)).sounds.length, { timeout: 25_000 }).toBeGreaterThan(before + 2);
        await expect(page.locator('.bible-bar').getByRole('button', { name: /^(Pause|Pausar)$/ })).toBeVisible();
        const { sounds, phone } = await heard(page);
        expect(phone, 'only one voice reads').toEqual([]);
        expect(large).toHaveLength(loaded);
        for (const { seconds, loudest } of sounds) {
            expect(seconds).toBeGreaterThan(0.5);
            expect(loudest).toBeGreaterThan(0.1);
        }

        await context.unroute(/\/voices\/v1\//);
        await page.goto('/');
        await openVoices(page, t);
        await button(t.remove).click();
        await button(t.sure).click();
        await expect(page.getByText(t.until)).toBeVisible();
        expect(await page.evaluate(async () => (await (await caches.open('rosary-voices-v1')).keys()).map(({ url }) => new URL(url).pathname))).toEqual(['/voices/v1/list.json']);
    });
}

const ANSWERS = {
    en: { ask: 'Ask a spiritual question...', companion: 'Ask AI Companion', play: 'Play audio', answer: 'St. Paul writes: “Hope does not disappoint us” (Romans 5:5).\n\n- Pray with Psalm 23:1-4.\n- Wait for the Lord.\n\nHe is near in 2027 too.' },
    es: { ask: 'Haz una pregunta espiritual...', companion: 'Preguntar al Compañero IA', play: 'Reproducir audio', answer: 'San Pablo escribe: «La esperanza no defrauda» (Romanos 5:5).\n\n- Ora con el Salmo 23:1-4.\n- Espera en el Señor.\n\nÉl está cerca también en 2027.' },
};
for (const language of ['en', 'es'] as const) {
    test(`the chosen voice also reads an answer of the AI, ${language}`, async ({ page, context }) => {
        const t = { ...WORDS[language], ...ANSWERS[language] };
        await startWithData(context, { rosary_settings: JSON.stringify({ language, readingVoices: { [language]: 'female' } }) });
        await context.addInitScript(hearVoices);
        await context.route('**/api/ai-chat', (route) => route.fulfill({ json: { response: t.answer }, headers: { 'access-control-allow-origin': '*' } }));
        await page.goto('/');
        await openVoices(page, t);
        await page.getByRole('button', { name: t.download, exact: true }).click();
        await expect(page.getByText(t.here)).toBeVisible({ timeout: 30_000 });
        await page.goto('/');
        await page.getByRole('button', { name: t.companion }).first().click();
        await page.getByPlaceholder(t.ask).fill('?');
        await page.keyboard.press('Enter');
        // The greeting has the first one
        await expect(page.getByRole('button', { name: t.play })).toHaveCount(2);
        await page.getByRole('button', { name: t.play }).last().click();
        // Four paragraphs, and at the end the button is ready again
        await expect.poll(async () => (await heard(page)).sounds.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(4);
        await expect(page.getByRole('button', { name: t.play }).last()).toBeVisible();
        const { sounds, phone } = await heard(page);
        expect(phone, 'only one voice reads').toEqual([]);
        for (const { seconds, loudest } of sounds) {
            expect(seconds).toBeGreaterThan(0.5);
            expect(loudest).toBeGreaterThan(0.1);
        }
    });
}

test('a voice with a damaged file is read by the phone, and can be downloaded again', async ({ page, context }) => {
    const t = WORDS.en;
    await startWithData(context, { rosary_settings: JSON.stringify({ language: 'en', readingVoices: { en: 'male' } }) });
    await context.addInitScript(hearVoices);
    // A server that sends half a file, and does not say so
    let isBroken = true;
    await context.route('**/voices/v1/john/05.bin', async (route) => {
        const response = await route.fetch();
        const body = await response.body();
        await route.fulfill({ status: 200, contentType: 'application/octet-stream', body: isBroken ? body.subarray(0, 500_000) : body });
    });
    await page.goto('/');
    await openVoices(page, t);
    await page.getByRole('button', { name: t.downloadMan }).click();
    await expect(page.getByText(t.here)).toBeVisible({ timeout: 30_000 });

    await page.goto('/');
    await page.locator('button.prayer-card', { hasText: t.bible }).click();
    await listenToBible(page).click();
    await expect.poll(async () => (await heard(page)).phone.length, { timeout: 20_000 }).toBeGreaterThan(5);
    expect((await heard(page)).sounds).toEqual([]);

    isBroken = false;
    await page.goto('/');
    await openVoices(page, t);
    // Only the damaged file has to be loaded again
    await expect(page.getByRole('button', { name: t.downloadMan })).toHaveText(/^Download 1\sMB$/);
    await page.getByRole('button', { name: t.downloadMan }).click();
    await expect(page.getByText(t.here)).toBeVisible({ timeout: 30_000 });
});
