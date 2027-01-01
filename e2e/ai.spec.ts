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
