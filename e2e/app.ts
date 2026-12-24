import { readFileSync } from 'node:fs';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { APP_URL } from './app-url';

/** A Wednesday morning, so the Rosary of the day is Glorious. The storage fixtures use the same "today". */
export const TODAY = '2026-12-23';
export const MORNING = `${TODAY}T10:00:00-06:00`;

/** Invented data of someone who has used the app for over a year. */
export const heavyUser: Record<string, string> = JSON.parse(
    readFileSync(new URL('../src/test/fixtures/storage-heavy-user.json', import.meta.url), 'utf8'),
);

// ─── Everything outside the app is replaced ────────────────────────────────

/** The space icons take up is the same as with the real icon font. */
const ICON_FONT_CSS = `.material-icons, .material-symbols-outlined {
    display: inline-block; width: 1em; height: 1em; overflow: hidden;
    font-size: 24px; line-height: 1; white-space: nowrap;
}`;

const API_REPLIES: Record<string, unknown> = {
    '/api/liturgy': {
        date: TODAY,
        season: 'advent',
        season_week: 4,
        weekday: 'wednesday',
        celebrations: [{ title: 'Test weekday', colour: 'violet', rank: 'weekday', rank_num: 3 }],
    },
    '/api/readings': { title: 'Test day', readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }] },
    '/api/vatican-reflection': { reflection: null },
    '/api/bible': { text: 'Invented chapter.' },
};

/** Answers every /api call and lets nothing else leave this computer. */
async function replaceTheOutsideWorld(context: BrowserContext, unexpected: string[]) {
    const { host } = new URL(APP_URL);
    await context.route(new RegExp(`^https?://(?!${host}/(?!api/))`), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname in API_REPLIES) return route.fulfill({ json: API_REPLIES[url.pathname], headers: { 'access-control-allow-origin': '*' } });
        if (url.host === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: ICON_FONT_CSS });
        // The background picture of the Mysteries screen is still loaded from outside.
        if (url.host === 'lh3.googleusercontent.com') return route.abort();
        unexpected.push(url.href);
        return route.abort();
    });
}

/** Speech that "says" everything at once: `onstart`, then `onend`, within 5 ms. */
function installInstantSpeech() {
    let timers: number[] = [];
    const speech = {
        speaking: false,
        paused: false,
        pending: false,
        getVoices: () => [],
        pause() {},
        resume() {},
        cancel() {
            timers.forEach((timer) => clearTimeout(timer));
            timers = [];
        },
        speak(utterance: SpeechSynthesisUtterance) {
            timers = [
                window.setTimeout(() => utterance.onstart?.(new Event('start') as SpeechSynthesisEvent), 1),
                window.setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 3),
            ];
        },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: speech, configurable: true });
}

/** Someone who has chosen a language before. A test may still bring its own settings. */
function saveLanguage(language: string) {
    if (localStorage.getItem('e2e_language_saved')) return;
    localStorage.setItem('e2e_language_saved', 'yes');
    localStorage.setItem('rosary_settings', JSON.stringify({ language }));
}

async function prepare(context: BrowserContext, unexpected: string[], savedLanguage: string | null) {
    if (savedLanguage) await context.addInitScript(saveLanguage, savedLanguage);
    await context.clock.install({ time: MORNING });
    await context.addInitScript(installInstantSpeech);
    await replaceTheOutsideWorld(context, unexpected);
}

interface Fixtures {
    /** `null`: the app was never opened before, so it asks for the language. */
    savedLanguage: string | null;
    unexpectedCalls: string[];
    preparedApp: void;
    /** Opens a second, empty browser profile: what is left after clearing the site data. */
    emptyPhone: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
    savedLanguage: ['en', { option: true }],
    unexpectedCalls: async ({ browserName }, provide) => {
        const calls: string[] = [];
        await provide(calls);
        expect(calls, `calls that no test should make (${browserName})`).toEqual([]);
    },
    preparedApp: [
        async ({ context, unexpectedCalls, savedLanguage }, provide) => {
            await prepare(context, unexpectedCalls, savedLanguage);
            await provide();
        },
        { auto: true },
    ],
    emptyPhone: async ({ browser, unexpectedCalls, savedLanguage }, provide) => {
        const opened: BrowserContext[] = [];
        await provide(async () => {
            const context = await browser.newContext();
            opened.push(context);
            await prepare(context, unexpectedCalls, savedLanguage);
            return context.newPage();
        });
        for (const context of opened) await context.close();
    },
});

export { expect };

// ─── Steps a person takes ──────────────────────────────────────────────────

/** Fills the app's storage once, before the app is opened for the first time. */
export async function startWithData(context: BrowserContext, data: Record<string, string>) {
    await context.addInitScript((entries) => {
        if (localStorage.getItem('e2e_data_loaded')) return;
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
        localStorage.setItem('e2e_data_loaded', 'yes');
    }, data);
}

export const rosaryCard = (page: Page) => page.locator('button.prayer-card', { hasText: 'ROSARY' });

export async function openRosaryHome(page: Page) {
    await page.goto('/');
    await rosaryCard(page).click();
    await expect(page.locator('.mystery-card-title')).toBeVisible();
}

export async function startPraying(page: Page) {
    await openRosaryHome(page);
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    await expect(page.locator('.mystery-screen-container')).toBeVisible();
}

/** Home has two identical settings windows on top of each other; this is the one a person touches. */
export const settingsWindow = (page: Page) => page.locator('.settings-modal-v2').last();

export const nextButton = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });

/** What the person sees of the current step. */
export const stepOnScreen = (page: Page) =>
    page.evaluate(() => ({
        title: document.querySelector('.cinematic-title, .litany-title-new, .classic-card-title')?.textContent ?? '',
        text: [...document.querySelectorAll('.cinematic-text, .litany-row-new, .classic-text')].map((e) => e.textContent).join('\n'),
        progress: (document.querySelector('.progress-bar-fill') as HTMLElement | null)?.style.width,
    }));

export const stored = (page: Page, key: string) =>
    page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), key);

export const progressAt = (step: number, date = TODAY) => ({
    rosary_prayer_progress_glorious: JSON.stringify({ mysteryType: 'glorious', currentStepIndex: step, date, language: 'en' }),
});
