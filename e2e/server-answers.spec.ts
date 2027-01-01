/** Phase 4.1, T4.1.6: what a person sees when the server fails, answers late, or not at all. */
import type { Page, Route } from '@playwright/test';
import { expect, heavyUser, startWithData, test } from './app';

const CORS = { 'access-control-allow-origin': '*' };
const REFLECTION = { reflection: { title: 'Invented words of the Popes', content: 'Invented reflection.' } };
const WORDS = {
    en: { noPopes: 'The words of the Popes could not be loaded.', missing: 'The readings could not be loaded', again: 'Try again', ask: 'Ask a spiritual question...', send: 'Send message', companion: 'Ask AI Companion',
        sorry: 'I am sorry, I could not process your request at this time.', build: 'Build Inspiration', noInspiration: 'The inspiration could not be created. Please try again later.' },
    es: { noPopes: 'Las palabras de los Papas no se pudieron cargar.', missing: /Las lecturas no se pudieron cargar/, again: 'Intentar de nuevo', ask: 'Haz una pregunta espiritual...', send: 'Enviar mensaje', companion: 'Preguntar al Compañero IA',
        sorry: 'Lo siento, no pude procesar tu solicitud en este momento.', build: 'Crear Inspiración', noInspiration: 'No se pudo crear la inspiración. Inténtalo de nuevo más tarde.' },
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const FAILURES: Record<string, (route: Route) => unknown> = {
    'no connection': (route) => route.abort(),
    'an error': (route) => route.fulfill({ status: 502, json: { error: 'readings_unavailable' }, headers: CORS }),
    'a page that is not an answer': (route) => route.fulfill({ body: '<html>Sign in</html>', contentType: 'text/html', headers: CORS }),
};

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        test.beforeEach(({ context }) => startWithData(context, { ...heavyUser, rosary_settings: JSON.stringify({ language }) }));

        for (const [failure, reply] of Object.entries(FAILURES)) {
            test(`the words of the Popes with ${failure}: the readings stay`, async ({ page, context }) => {
                await context.route(/\/api\/vatican-reflection/, reply);
                await page.goto('/#/daily-readings');
                await expect(page.locator('.readings-part-open')).toHaveText(['1:1']);
                await expect(page.getByText(t.noPopes)).toBeVisible();
                await expect(button(page, t.again)).toHaveCount(1);
                await expect(page.getByText(t.missing)).toHaveCount(0);
                await expect(page.getByText(REFLECTION.reflection.title)).toHaveCount(0);
            });

            test(`the readings with ${failure}: the words of the Popes stay`, async ({ page, context }) => {
                await context.route(/\/api\/readings/, reply);
                await context.route(/\/api\/vatican-reflection/, (route) => route.fulfill({ json: REFLECTION, headers: CORS }));
                await page.goto('/#/daily-readings');
                await expect(page.getByText(t.missing)).toBeVisible();
                await expect(page.getByText(REFLECTION.reflection.title).first()).toBeVisible();
            });
        }

        test('Daily Readings when the server never answers: it does not load for ever', async ({ page, context }) => {
            await context.route(/\/api\/(readings|vatican-reflection)/, () => {});
            const asks = (route: string) => page.waitForRequest((request) => request.url().includes(`/api/${route}`));
            const [readings, reflection] = [asks('readings'), asks('vatican-reflection')];
            await page.goto('/#/daily-readings');
            // Both at the same time
            await Promise.all([readings, reflection]);
            await expect(page.locator('.ui-skeleton')).toBeVisible();
            await page.clock.runFor(21_000);
            await expect(page.getByText(t.missing)).toBeVisible();
            await expect(button(page, t.again)).toBeVisible();
        });

        test('the AI fails: it says so in the right language, and the log keeps the question private', async ({ page, context }) => {
            const logged: string[] = [];
            page.on('console', (message) => logged.push(message.text()));
            await context.route(/\/api\/(ai-chat|sermon)/, (route) => route.fulfill({ status: 503, json: { error: 'ai_not_configured' }, headers: CORS }));

            await page.goto('/#/prayer-selection');
            await button(page, t.companion).first().click();
            await page.getByPlaceholder(t.ask).fill('An invented private question');
            await button(page, t.send).click();
            await expect(page.getByText(t.sorry)).toBeVisible();
            expect(logged.join(' ')).not.toMatch(/private question|AI Debug/);

            await page.goto('/#/inspiration-ai');
            await page.getByRole('button', { name: t.build }).click();
            await expect(page.locator('.inspiration-error-msg')).toHaveText(t.noInspiration);
        });
    });
}
