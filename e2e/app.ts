import { readFileSync } from 'node:fs';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import biblePlan from '../src/data/bibleInYearPlan.json' with { type: 'json' };
import gospelPlan from '../src/data/biblePlanGospel2027.json' with { type: 'json' };
import { bookOf } from '../src/utils/bibleBooks.js';
import { parseCitation } from '../src/utils/bibleRefs.js';
import { APP_URL } from './app-url';

/** A Wednesday morning, so the Rosary of the day is Glorious. The storage fixtures use the same "today". */
export const TODAY = '2026-12-23';
export const daysAgo = (days: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
export const MORNING = `${TODAY}T10:00:00-06:00`;

/** Invented data of someone who has used the app for over a year. */
export const heavyUser: Record<string, string> = JSON.parse(
    readFileSync(new URL('../src/test/fixtures/storage-heavy-user.json', import.meta.url), 'utf8'),
);

// ─── Everything outside the app is replaced ────────────────────────────────

const API_REPLIES: Record<string, unknown> = {
    '/api/liturgy': {
        date: TODAY,
        season: 'advent',
        season_week: 4,
        weekday: 'wednesday',
        celebrations: [{ title: 'Test weekday', colour: 'violet', rank: 'weekday', rank_num: 3 }],
    },
    '/api/readings': {
        title: 'Test day',
        readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }],
        v2: {
            source: { id: 'usccb-feed', name: 'USCCB', url: 'https://bible.usccb.org/bible/readings/122326.cfm', copyright: 'Invented notice, as long as the real one often is. Copyright © Invented Owner. All rights reserved. Neither this work nor any part of it may be reproduced.' },
            readings: [{ alternatives: [] }],
        },
    },
    '/api/vatican-reflection': { reflection: null },
};

// ─── A Bible with invented words ───────────────────────────────────────────

/** Its book is in the first brackets, for example GEN. */
export const BIBLE_BOOK = /\/bible\/v1\/(?:en|es)\/([0-9A-Z]{3})\.json$/;
/** Where the readings of the plan begin: "PSA 119" has 1 and 89. */
const beginnings = new Map<string, Set<number>>();
for (const day of [...biblePlan, ...gospelPlan]) for (const citation of [day.first_reading, day.second_reading, day.psalm_proverbs, (day as { gospel?: string }).gospel]) {
    for (const { book, chapter, fromVerse = 1 } of citation ? parseCitation(citation) : []) {
        const key = `${book} ${chapter}`;
        beginnings.set(key, (beginnings.get(key) ?? new Set()).add(fromVerse));
    }
}
/** `words` gives the paragraphs of some chapters: `{ 'GEN 1': ['Invented one.', 'Invented two.'] }`. All others say "Invented chapter." */
const inventedBook = (id: string, words: Record<string, string[]>) => ({
    id, name: id,
    chapters: Array.from({ length: bookOf(id).chapters }, (_, index) => {
        const key = `${id} ${index + 1}`;
        const paragraphs = words[key]?.map((t, at) => [{ v: `${at + 1}`, t }]) ?? [[...(beginnings.get(key) ?? [1])].sort((a, b) => a - b).map((v) => ({ v: `${v}`, t: 'Invented chapter.' }))];
        return { n: index + 1, paragraphs: paragraphs.map((verses) => ({ kind: 'prose', verses })) };
    }),
});
export const inventBible = async (context: BrowserContext, words: Record<string, string[]> = {}) => {
    await context.route(/\/bible\/v1\/(en|es)\/index\.json$/, (route) => route.fulfill({ json: { bytes: 5_600_000 } }));
    await context.route(BIBLE_BOOK, (route) => route.fulfill({ json: inventedBook(BIBLE_BOOK.exec(route.request().url())![1], words) }));
};

/** Answers every /api call and lets nothing else leave this computer. */
async function replaceTheOutsideWorld(context: BrowserContext, unexpected: string[]) {
    const { host } = new URL(APP_URL);
    await context.route(new RegExp(`^https?://(?!${host}/(?!api/))`), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname in API_REPLIES) return route.fulfill({ json: API_REPLIES[url.pathname], headers: { 'access-control-allow-origin': '*' } });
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
        getVoices: () => [
            { name: 'Test Zira', lang: 'en-US', localService: true }, { name: 'Test David', lang: 'en-US', localService: true },
            { name: 'Test Helena', lang: 'es-ES', localService: true }, { name: 'Test Pablo', lang: 'es-ES', localService: true },
        ],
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
    // The real one only takes the voices of this computer
    Object.assign(window, { SpeechSynthesisUtterance: class { text: string; constructor(text: string) { this.text = text; } } });
}

/** Someone who has used the app before, in this language. A test may still bring its own settings. */
function saveLanguage(language: string) {
    if (localStorage.getItem('e2e_language_saved')) return;
    localStorage.setItem('e2e_language_saved', 'yes');
    localStorage.setItem('rosary_settings', JSON.stringify({ language }));
}

async function prepare(context: BrowserContext, unexpected: string[], savedLanguage: string | null, recordings = false) {
    if (savedLanguage) await context.addInitScript(saveLanguage, savedLanguage);
    await context.clock.install({ time: MORNING });
    await context.addInitScript(installInstantSpeech);
    await replaceTheOutsideWorld(context, unexpected);
    await inventBible(context);
    // Only the server has readings: what the app does without it is in mass-readings.spec.ts
    await context.route('**/readings/v1/**', (route) => route.abort());
    // Without the recordings the voice of the phone says everything, and a test can decide when it has finished
    if (!recordings) await context.route('**/audio/v1/**', (route) => route.abort());
}

interface Fixtures {
    /** `null`: the app was never opened before, so it starts in the language of the phone. */
    savedLanguage: string | null;
    /** The recorded prayers can be loaded. */
    recordings: boolean;
    unexpectedCalls: string[];
    preparedApp: void;
    /** Opens a second, empty browser profile: what is left after clearing the site data. */
    emptyPhone: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
    savedLanguage: ['en', { option: true }],
    recordings: [false, { option: true }],
    unexpectedCalls: async ({ browserName }, provide) => {
        const calls: string[] = [];
        await provide(calls);
        expect(calls, `calls that no test should make (${browserName})`).toEqual([]);
    },
    preparedApp: [
        async ({ context, unexpectedCalls, savedLanguage, recordings }, provide) => {
            await prepare(context, unexpectedCalls, savedLanguage, recordings);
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

/** The window with everything that can be set while praying. */
export const openOptions = (page: Page) => page.getByRole('button', { name: /^(Prayer options|Opciones de oración)$/ }).click();

export async function openSettingsWhilePraying(page: Page) {
    await openOptions(page);
    await page.getByRole('button', { name: /^(All settings|Toda la configuración)/ }).click();
}

export async function setOption(page: Page, name: RegExp, isOn: boolean) {
    await openOptions(page);
    await page.locator('.prayer-options').getByRole('switch', { name }).setChecked(isOn);
    await closeWindow(page);
}

export async function chooseLayout(page: Page, layout: 'cinematic' | 'classic') {
    await openOptions(page);
    await page.locator('.prayer-options').getByRole('button', { name: layout === 'classic' ? /^(Classic|Clásico)$/ : /^(Cinematic|Inmersivo)$/ }).click();
    await closeWindow(page);
}

/** The place on the string of beads, as it is written there. */
export const beadCount = (page: Page) => page.locator('.bead-string-count');

async function closeWindow(page: Page) {
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
}

export const nextButton = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });

/** What the person sees of the current step. */
export const stepOnScreen = (page: Page) =>
    page.evaluate(() => ({
        title: document.querySelector('.prayer-title')?.textContent ?? '',
        text: [...document.querySelectorAll('.prayer-text, .litany-row-new')].map((e) => e.textContent).join('\n'),
        progress: document.querySelector('.prayer-header-place small')?.textContent?.match(/\d+%/)?.[0],
    }));

export const stored = (page: Page, key: string) =>
    page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), key);

export const progressAt = (step: number, date = TODAY) => ({
    rosary_prayer_progress_glorious: JSON.stringify({ mysteryType: 'glorious', currentStepIndex: step, date, language: 'en' }),
});

// ─── Bible in a Year ───────────────────────────────────────────────────────

/** The date and the number of the day that is open. */
export const bibleDay = (page: Page) => page.locator('.bible-day-name');
/** Listen, Pause, Go on or Listen again, for the whole day. */
export const listenToBible = (page: Page) => page.locator('.bible-day-listen');
export const bibleChapter = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^(Read|Leer): ${title}(, (read|leído))?$`) });
/** The full names of the chapters of the day, such as "Genesis 3". */
export const bibleChapters = (page: Page) =>
    page.locator('.bible-chapter').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.replace(/^(Read|Leer): |, (read|leído)$/g, '')));
export const bibleReader = (page: Page) => page.locator('dialog.bible-reader[open]');

interface Heard {
    /** `atOnce`: how often something was said while something else was still being said. */
    heard: { said: string[]; cancels: number; atOnce: number; now: SpeechSynthesisUtterance | null };
}

/** From now on the test decides when the voice has finished each phrase. */
export async function takeOverSpeech(page: Page) {
    await page.evaluate(() => {
        const heard: Heard['heard'] = { said: [], cancels: 0, atOnce: 0, now: null };
        Object.assign(window, { heard });
        window.speechSynthesis.speak = (utterance) => {
            const text = utterance.text.replace(/[\u200B\u200C]/g, '').trim();
            if (!text) return;
            if (heard.now) heard.atOnce++;
            heard.said.push(text);
            heard.now = utterance;
            utterance.onstart?.(new Event('start') as SpeechSynthesisEvent);
        };
        window.speechSynthesis.cancel = () => { heard.cancels++; heard.now = null; };
    });
    return {
        said: () => page.evaluate(() => [...(window as unknown as Heard).heard.said]),
        cancels: () => page.evaluate(() => (window as unknown as Heard).heard.cancels),
        atOnce: () => page.evaluate(() => (window as unknown as Heard).heard.atOnce),
        /** In which language and at which speed it is being said. */
        manner: () => page.evaluate(() => {
            const { now } = (window as unknown as Heard).heard;
            return now && { lang: now.lang, rate: now.rate };
        }),
        /** What is being said at this moment, or null. */
        now: () => page.evaluate(() => (window as unknown as Heard).heard.now?.text.replace(/[\u200B\u200C]/g, '').trim() ?? null),
        /** A long text is spoken in parts. This finishes all of them that begin before `next` does. */
        async finishUntil(next: RegExp) {
            for (let part = 0; part < 30; part++) if (!(await this.finish(next))) return;
        },
        /** The present phrase ends, and what follows it begins. Not when it is `unless`: then it returns false. */
        async finish(unless?: RegExp) {
            // Looked at and ended in one step. Otherwise the next phrase could begin in between, and be ended unseen.
            const hasEnded = await page.evaluate((stop) => {
                const { heard } = window as unknown as Heard;
                const utterance = heard.now;
                if (stop && utterance && new RegExp(stop.source, stop.flags).test(utterance.text.replace(/[\u200B\u200C]/g, '').trim())) return false;
                heard.now = null;
                utterance?.onend?.(new Event('end') as SpeechSynthesisEvent);
                return true;
            }, unless && { source: unless.source, flags: unless.flags });
            if (!hasEnded) return false;
            await page.waitForTimeout(700); // The app waits half a second between two prayers
            return true;
        },
    };
}

// ─── Daily Readings ────────────────────────────────────────────────────────

/** The large button: "Listen · 3 min", "Go on · 2 min", "Listen again · 3 min" or "Pause". */
export const listenToReadings = (page: Page) => page.locator('.readings-listen');
/** The cards of the day, one for each reading and one for the words of the Popes. */
export const readingParts = (page: Page) => page.locator('.readings-part');
export const readingsReader = (page: Page) => page.locator('dialog.part-reader[open]');
