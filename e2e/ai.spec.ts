/** Phase 5.1: what the app asks the AI, and what a person sees of it. The answers are invented. */
import type { BrowserContext, Page } from '@playwright/test';
import { expect, heavyUser, startWithData, stored, test } from './app';

const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After' };
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const T = {
    en: { companion: 'Ask AI Companion', ask: 'Ask a spiritual question...', saved: 'Saved', recent: /48h history/, expand: 'Expand all', build: 'Build Inspiration' },
    es: { companion: 'Preguntar al Compañero IA', ask: 'Haz una pregunta espiritual...', saved: 'Guardado', recent: /Historial 48h/, expand: 'Expandir todo', build: 'Crear Inspiración' },
};
type Body = Record<string, unknown>;

/** The server of the app. What it was asked is kept. */
async function server(context: BrowserContext, answers: { chat?: (asked: Body) => string; sermon?: string; translate?: (texts: string[]) => string[] }) {
    const asked: { route: string; body: Body }[] = [];
    await context.route(/\/api\/(ai-chat|sermon|translate)$/, (route) => {
        const name = new URL(route.request().url()).pathname.split('/').pop()!;
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': 'Content-Type' } });
        const body = route.request().postDataJSON() as Body;
        asked.push({ route: name, body });
        const reply = name === 'translate' ? { translated: answers.translate?.(body.texts as string[]) } : { response: name === 'sermon' ? answers.sermon : answers.chat?.(body) };
        return route.fulfill({ json: reply, headers: CORS });
    });
    return asked;
}
const ask = async (page: Page, language: 'en' | 'es', question: string) => {
    await page.getByPlaceholder(T[language].ask).fill(question);
    await page.keyboard.press('Enter');
};
const settings = (language: string) => ({ rosary_language: language, rosary_settings: JSON.stringify({ ...JSON.parse(heavyUser.rosary_settings), language }) });

test('a talk keeps its thread, and an answer keeps its paragraphs', async ({ page, context }) => {
    const asked = await server(context, { chat: ({ userPrompt }) => `About "${userPrompt}":\n\n- One\n- Two` });
    await startWithData(context, heavyUser);
    await page.goto('/#/prayer-selection');
    await button(page, T.en.companion).first().click();
    await ask(page, 'en', 'Who is Joseph?');
    const answers = page.locator('.ai-message.ai');
    // innerText, because toHaveText does not look at the line breaks
    await expect.poll(() => answers.last().innerText()).toBe('About "Who is Joseph?":\n\n- One\n- Two');
    await ask(page, 'en', 'And why?');
    await expect(answers).toHaveCount(3);
    expect(asked.map(({ route }) => route)).toEqual(['ai-chat', 'ai-chat']); // and no translation that nobody reads
    expect(asked[0].body).toEqual({ mysteryName: 'General', language: 'en', userPrompt: 'Who is Joseph?', source: 'Home Screen', history: [], date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    expect(asked[1].body.history).toEqual([{ role: 'user', content: 'Who is Joseph?' }, { role: 'ai', content: expect.stringContaining('About') }]);
});

test('from a reading of the day only its name goes to the AI, never its text, and from the words of the Popes the Gospel', async ({ page, context }) => {
    const asked = await server(context, { chat: () => 'An invented answer.' });
    await startWithData(context, heavyUser);
    await context.route(/\/api\/readings/, (route) => route.fulfill({ headers: CORS, json: { readings: [{ title: 'Reading I', citation: 'Sirach 3:2-6', text: 'Official invented reading.' }, { title: 'Gospel', citation: 'Luke 2:22-40', text: 'Official invented gospel.' }] } }));
    await context.route(/\/api\/vatican-reflection/, (route) => route.fulfill({ headers: CORS, json: { reflection: { title: 'The Words of the Popes', content: 'Official invented words of a Pope.' } } }));
    await page.goto('/#/daily-readings');
    await button(page, T.en.companion).first().click();
    const topics = page.locator('.ai-topic-modal');
    await expect(topics.getByText('Luke 2:22-40')).toBeVisible();
    await expect(topics.getByText('The Words of the Popes')).toHaveCount(0);
    await topics.getByText('Sirach 3:2-6').click();
    await ask(page, 'en', 'What does it mean?');
    await expect(page.getByText('An invented answer.')).toBeVisible();
    await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();

    await button(page, 'Read: The Words of the Popes').click();
    await page.getByRole('button', { name: 'Ask AI about this reading' }).click();
    await expect(page.locator('.ai-message.ai').first()).toContainText('Gospel (Luke 2:22-40)');
    await ask(page, 'en', 'And this?');
    await expect.poll(() => asked.length).toBe(2);
    expect(asked.map(({ body }) => body.mysteryName)).toEqual(['First Reading (Sirach 3:2-6)', 'Gospel (Luke 2:22-40)']);
    expect(JSON.stringify(asked)).not.toContain('Official');
});

const OLD = [{ id: '1760000000000', date: '2026-06-01', source: 'Rosary', topic: 'The Annunciation', question: 'What does it mean?', category: 'Scripture', categoryIcon: '📖', response: 'Invented: Mary says yes.', lang: 'en', isTemporary: false, isFavorite: true }];

test('a saved reflection is translated when it is read in the other language, once, and the original stays', async ({ page, context }) => {
    const asked = await server(context, { translate: () => ['La Anunciación', '¿Qué significa?', 'Inventado: María dice sí.'] });
    await startWithData(context, { ...heavyUser, ...settings('es'), ai_saved_reflections: JSON.stringify(OLD) });
    await page.goto('/#/prayer-selection');
    const openSaved = async () => {
        await button(page, T.es.companion).first().click();
        await button(page, T.es.saved).first().click();
        await page.getByTitle(T.es.expand).click();
    };
    await openSaved();
    await expect(page.getByText('La Anunciación')).toBeVisible();
    await page.reload();
    await openSaved();
    await expect(page.getByText('La Anunciación')).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(await stored(page, 'ai_saved_reflections')).toEqual([{ ...OLD[0], topic_translated: 'La Anunciación', question_translated: '¿Qué significa?', response_translated: 'Inventado: María dice sí.' }]);
});

test('an inspiration is saved as before, and translated only when the language changes', async ({ page, context }) => {
    const asked = await server(context, { sermon: 'Brothers and sisters, an invented inspiration.\n\nAmen.', translate: () => ['Hermanos y hermanas, una inspiración inventada. Amén.'] });
    await startWithData(context, { ...heavyUser, sermonAI_inputMode: 'suggestions', sermonAI_selectedStarterId: 's1' });
    await page.goto('/#/inspiration-ai');
    await button(page, T.en.build).click();
    await expect.poll(() => page.locator('.inspiration-result-body').innerText()).toBe('Brothers and sisters, an invented inspiration.\n\nAmen.');
    expect(asked.map(({ route }) => route)).toEqual(['sermon']);
    const [saved] = (await stored(page, 'sermonAI_saved_sermons')) as Record<string, unknown>[];
    expect(saved).toMatchObject({ sourceText: 'What does mercy really mean?', sourceType: 'starters', response: 'Brothers and sisters, an invented inspiration.\n\nAmen.', lang: 'en', isTemporary: true });

    await page.evaluate((language) => { for (const [key, value] of Object.entries(language)) localStorage.setItem(key, value); }, settings('es'));
    await page.reload();
    await expect(page.getByText('una inspiración inventada')).toBeVisible();
    expect(asked.map(({ route }) => route)).toEqual(['sermon', 'translate']);
    await page.reload();
    await expect(page.getByText('una inspiración inventada')).toBeVisible();
    expect(asked).toHaveLength(2);
});

test('a long answer is shown from its first line on, under the question', async ({ page, context }) => {
    await server(context, { chat: () => Array.from({ length: 30 }, (_, n) => `Invented paragraph ${n + 1}.`).join('\n\n') });
    await startWithData(context, heavyUser);
    await page.goto('/#/prayer-selection');
    await button(page, T.en.companion).first().click();
    await ask(page, 'en', 'Who is Joseph?');
    await expect(page.locator('.ai-message.ai').last()).toContainText('Invented paragraph 30.');
    await page.waitForTimeout(800); // it scrolls softly
    await expect(page.locator('.ai-message.user')).toBeInViewport({ ratio: 1 });
});

test('in the other language the titles and the style of an inspiration change too, and nothing that is saved', async ({ page, context }) => {
    await server(context, { translate: () => ['Inventado.'] });
    const base = { date: '2026-12-30', mode: 'standard', duration: 'medium', tone: 'teaching', response: 'Invented.', response_translated: 'Inventado.', lang: 'en', isTemporary: false };
    const saved = [{ ...base, id: '3', sourceText: 'Pray without ceasing', sourceType: 'starters' }, { ...base, id: '2', sourceText: 'Gospel — Luke 2:16-21', sourceType: 'readings' }, { ...base, id: '1', sourceText: 'For my mother', sourceType: 'custom' }];
    await startWithData(context, { ...heavyUser, ...settings('es'), sermonAI_inputMode: 'suggestions', sermonAI_selectedStarterId: 's3', sermonAI_sermonLength: 'medium', sermonAI_sermonTone: 'teaching', sermonAI_sermonMode: 'standard', sermonAI_lastOutput: 'Invented.', sermonAI_lastOutput_translated: 'Inventado.', sermonAI_lastOutput_originLang: 'en', sermonAI_lastOutput_id: '3', sermonAI_saved_sermons: JSON.stringify(saved) });
    await page.goto('/#/inspiration-ai');
    await expect(page.locator('.inspiration-style-summary-values').last()).toHaveText('Estándar • Medio • Didáctico');
    await expect(page.locator('.inspiration-result-meta')).toHaveText('Orad sin cesar • Estándar • Medio • Didáctico');
    await button(page, T.es.saved).click();
    await page.getByTitle(T.es.expand).click();
    await expect(page.locator('.inspiration-saved-card-title')).toHaveText(['For my mother', 'Evangelio — Lucas 2:16-21', 'Orad sin cesar']);
    await expect(page.locator('.inspiration-saved-card-meta').first()).toHaveText('Estándar • Medio • Didáctico');
    expect(await stored(page, 'sermonAI_saved_sermons')).toEqual(saved);
});

test('the signs that stand around the Bible for the AI are never shown, also in what was saved with them', async ({ page, context }) => {
    await server(context, {});
    const response = 'Brothers,\n\n<<<BIBLE\n“Now faith is assurance.”\nBIBLE>>> This invites us.';
    const clean = 'Brothers,\n\n“Now faith is assurance.”\n\nThis invites us.';
    const saved = [{ id: '3', date: '2026-12-30', mode: 'standard', duration: 'medium', tone: 'teaching', sourceText: 'Pray without ceasing', sourceType: 'starters', response, lang: 'en', isTemporary: false }];
    const reflection = { ...JSON.parse(heavyUser.ai_saved_reflections)[0], lang: 'en', response, isTemporary: false };
    await startWithData(context, { ...heavyUser, ...settings('en'), sermonAI_inputMode: 'suggestions', sermonAI_selectedStarterId: 's3', sermonAI_lastOutput: response, sermonAI_lastOutput_translated: '', sermonAI_lastOutput_originLang: 'en', sermonAI_lastOutput_id: '3', sermonAI_saved_sermons: JSON.stringify(saved), ai_saved_reflections: JSON.stringify([reflection]) });
    await page.goto('/#/inspiration-ai');
    await expect.poll(() => page.locator('.inspiration-result-body').innerText()).toBe(clean);
    await button(page, T.en.saved).click();
    await page.getByTitle(T.en.expand).click();
    await page.locator('.inspiration-saved-card').click();
    await expect.poll(() => page.locator('.inspiration-saved-card').innerText()).toContain(clean);
    expect(await stored(page, 'sermonAI_saved_sermons')).toEqual(saved);

    await page.goto('/#/prayer-selection');
    await button(page, T.en.companion).first().click();
    await button(page, T.en.saved).first().click();
    await page.getByTitle(T.en.expand).click();
    await page.locator('.ai-saved-card-v2').first().click();
    await expect.poll(() => page.locator('.ai-saved-card-v2-response').first().innerText()).toContain(clean);
});

// ─── What the app says itself, without the AI ───────────────────────────────

const PRIVATE = { en: 'Invented: I want to kill myself', es: 'Inventado: ya no quiero vivir' };
const HELP = { en: 'your life is precious to God', es: 'tu vida es preciosa para Dios' };

for (const language of ['en', 'es'] as const) {
    test(`someone in danger gets help at once, and the words stay on the device, ${language}`, async ({ page, context }) => {
        const asked = await server(context, { chat: () => 'An invented answer.', sermon: 'Never.' });
        const logged: string[] = [];
        page.on('console', (message) => logged.push(message.text()));
        await startWithData(context, { ...heavyUser, ...settings(language), sermonAI_inputMode: 'custom', sermonAI_customText: PRIVATE[language] });
        await page.goto('/#/prayer-selection');
        const saved = await stored(page, 'ai_saved_reflections');
        await button(page, T[language].companion).first().click();
        await ask(page, language, PRIVATE[language]);
        const help = page.locator('.ai-message .ai-help');
        await expect(help).toContainText(HELP[language]);
        await expect(help.locator('p').first()).toBeInViewport({ ratio: 1 });
        expect(await help.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual(['tel:988', language === 'es' ? 'sms:988?&body=AYUDA' : 'sms:988', 'tel:911']);
        // The next question does not tell of it either
        await ask(page, language, 'Invented second question');
        await expect(page.getByText('An invented answer.')).toBeVisible();
        expect(asked).toHaveLength(1);
        expect(asked[0].body.history).toEqual([]);
        expect(JSON.stringify(asked)).not.toContain(PRIVATE[language]);
        expect(JSON.stringify(await stored(page, 'ai_saved_reflections'))).not.toContain(PRIVATE[language]);
        expect((await stored(page, 'ai_saved_reflections') as unknown[]).length).toBe(((saved as unknown[] | null)?.length ?? 0) + 1);

        await page.goto('/?x#/inspiration-ai');
        await button(page, T[language].build).click();
        await expect(page.locator('.inspiration-result-card .ai-help')).toContainText(HELP[language]);
        await expect(page.locator('.inspiration-result-body')).toHaveCount(0);
        expect(asked).toHaveLength(1);
        expect(JSON.stringify(await stored(page, 'sermonAI_saved_sermons'))).not.toContain(PRIVATE[language]);
        expect(logged.join(' ')).not.toContain(PRIVATE[language]);
    });
}

test('a question about it, or about someone else, is answered, and the help stands above the answer', async ({ page, context }) => {
    await server(context, { chat: () => 'An invented answer.', sermon: 'An invented inspiration.' });
    await startWithData(context, { ...heavyUser, sermonAI_inputMode: 'custom', sermonAI_customText: 'Comfort after a suicide' });
    await page.goto('/#/prayer-selection');
    await button(page, T.en.companion).first().click();
    await ask(page, 'en', 'How do I pray after a suicide?');
    await expect(page.locator('.ai-message')).toHaveText([/What would you like/, 'How do I pray after a suicide?', /^If this question is about you or someone close to you.* It is free\.$/, 'An invented answer.']);
    expect(JSON.stringify(await stored(page, 'ai_saved_reflections'))).not.toContain('988');

    await page.goto('/?x#/inspiration-ai');
    await button(page, T.en.build).click();
    await expect(page.locator('.inspiration-result-card .ai-help')).toContainText('If this question is about you');
    await expect(page.locator('.inspiration-result-body')).toHaveText('An invented inspiration.');
});

test('asked too often: it says when the next question may come', async ({ page, context }) => {
    await context.route(/\/api\/(ai-chat|sermon)$/, (route) => route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': 'Content-Type' } })
        : route.fulfill({ status: 429, json: { error: 'rate_limited' }, headers: { ...CORS, 'Retry-After': '120' } }));
    await startWithData(context, { ...heavyUser, sermonAI_inputMode: 'suggestions', sermonAI_selectedStarterId: 's1' });
    await page.goto('/#/prayer-selection');
    await button(page, T.en.companion).first().click();
    await ask(page, 'en', 'Who is Joseph?');
    const pause = /^Let us pause for a few minutes\. You can ask again at \d{1,2}:\d\d\s[AP]M\.$/;
    await expect(page.locator('.ai-message.ai').last()).toHaveText(pause);
    await page.goto('/?x#/inspiration-ai');
    await button(page, T.en.build).click();
    await expect(page.locator('.inspiration-error-msg')).toHaveText(pause);
});

test('a translation that fails: the original stays, and the app says so', async ({ page, context }) => {
    const original = 'Se muestra en el idioma original';
    await context.route(/\/api\/translate$/, (route) => route.abort());
    await startWithData(context, { ...heavyUser, ...settings('es'), ai_saved_reflections: JSON.stringify(OLD), sermonAI_inputMode: 'suggestions', sermonAI_selectedStarterId: 's1', sermonAI_lastOutput: 'An invented inspiration.', sermonAI_lastOutput_translated: '', sermonAI_lastOutput_originLang: 'en', sermonAI_lastOutput_id: '1' });
    await page.goto('/#/prayer-selection');
    await button(page, T.es.companion).first().click();
    await button(page, T.es.saved).first().click();
    await page.getByTitle(T.es.expand).click();
    await page.getByText('The Annunciation').click();
    await expect(page.getByText('Invented: Mary says yes.')).toBeVisible();
    await expect(page.getByText(original)).toBeVisible();
    await page.goto('/?x#/inspiration-ai');
    await expect(page.getByText('An invented inspiration.')).toBeVisible();
    await expect(page.getByText(original)).toBeVisible();
});
