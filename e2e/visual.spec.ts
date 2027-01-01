/**
 * Phase 6.1: pictures of every screen and window, in both languages and at three sizes.
 *
 * A change to the styles shows here as a difference. If the change was intended, look at the
 * new picture first, and then keep it:  npx playwright test visual --update-snapshots
 * Only these tests:                     npx playwright test visual
 *
 * The pictures were made on Windows. Another system draws letters a little differently.
 */
import type { BrowserContext, Page } from '@playwright/test';
import { clipNow, finishClip, listenToClips } from './clips';
import { BIBLE_BOOK, TODAY, expect, heavyUser, openOptions, setOption, startWithData, takeOverSpeech, test } from './app';

const SIZES = [[375, 812], [690, 829], [1280, 800]] as const;
type Language = 'en' | 'es';

const WORDS = {
    en: {
        settings: 'Settings', data: 'Data Management', import: 'Import Data Backup', restore: 'Restore points', journeys: 'Past journeys',
        textSize: 'Text Size', announcement: 'Mystery Announcement', voices: 'Voices', offline: 'Download prayers for offline', offlineBible: 'Download the whole Bible', biblePlan: 'Bible in a Year plan', dates: 'EDIT',
        version: 'View version information', learnMore: 'Learn More', reflection: 'Reflection', aiTab: 'AI Chat', ai: 'Ask AI Companion', saved: 'Saved',
        clearAll: 'Clear All Progress', bibleProgress: 'View Progress', progress: 'Progress', pray: 'Pray', play: 'Play', mysteries: 'Mysteries', silence: 'Silence for meditation',
    },
    es: {
        settings: 'Configuración', data: 'Gestión de Datos', import: 'Importar Datos', restore: 'Puntos de restauración', journeys: 'Recorridos anteriores',
        textSize: 'Tamaño de Texto', announcement: 'Anuncio del Misterio', voices: 'Voces', offline: 'Descargar oraciones sin conexión', offlineBible: 'Descargar toda la Biblia', biblePlan: 'Plan de la Biblia en un Año', dates: 'EDITAR',
        version: 'Ver información de la versión', learnMore: 'Profundizar', reflection: 'Reflexión', aiTab: 'Chat IA', ai: 'Preguntar al Compañero IA', saved: 'Guardado',
        clearAll: 'Borrar Todo el Progreso', bibleProgress: 'Ver progreso', progress: 'Progreso', pray: 'Rezar', play: 'Reproducir', mysteries: 'Misterios', silence: 'Silencio para meditar',
    },
};
type Words = (typeof WORDS)[Language];

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).last();
/** A line in Settings also holds the present choice. */
const line = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) }).last();

// ─── What is stored ────────────────────────────────────────────────────────

const step = (prayer: string, index: number, more = {}) => ({
    [`rosary_prayer_progress_${prayer}`]: JSON.stringify({ mysteryType: prayer, currentStepIndex: index, date: TODAY, language: 'en', ...more }),
});
const LAST_NIGHT = { date: '2026-12-22', savedAt: Date.parse('2026-12-22T23:50:00-06:00') };

interface View {
    address?: string;
    layout?: 'cinematic' | 'classic';
    fontSize?: 'normal' | 'large' | 'xl';
    data?: Record<string, string>;
    /** After the address was opened. */
    open?: (page: Page, words: Words, language: Language) => Promise<unknown>;
    /** The whole page, also what a person has to scroll to. */
    whole?: boolean;
    sizes?: readonly (readonly [number, number])[];
    recordings?: boolean;
    prepare?: (context: BrowserContext) => Promise<unknown>;
}

const PHONE = [SIZES[0]];
const prayer = (index: number, layout: View['layout'] = 'cinematic', more: View = {}): View => ({ address: 'prayer', layout, data: step('glorious', index), ...more });

const openSettings = (page: Page, t: Words) => button(page, t.settings).click();
/** The page behind the window always stands at the same place. */
const openLine = async (page: Page, name: string) => {
    await line(page, name).evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await line(page, name).click();
};
const inSettings = (name: keyof Words): View => ({
    address: 'home',
    open: async (page, t) => {
        await openSettings(page, t);
        await openLine(page, t[name]);
    },
});
const inData = (name: keyof Words): View => ({
    address: 'home',
    open: async (page, t) => {
        await openSettings(page, t);
        await openLine(page, t.data);
        await openLine(page, t[name]);
    },
});
const hideText = (page: Page) => setOption(page, /^(Prayer text|Texto de la oración)/, false);
const SILENT_FRUIT = { announce_fruit_in_decades: 'false' };
/** The phone's voice says the first words, and stays there. */
const startVoice = async (page: Page, t: Words) => {
    await takeOverSpeech(page);
    await button(page, t.play).click();
};
const startRecording = async (page: Page, t: Words, language: Language) => {
    await button(page, t.play).click();
    await expect.poll(() => clipNow(page, language)).not.toBeNull();
};

const INTENTIONS = {
    rosary_intentions_v1: JSON.stringify([
        { id: '1766700000003-a', text: 'An invented intention for the first decade', addedOn: '2026-12-22', state: 'active', decade: 1, changedAt: 3 },
        { id: '1766700000002-b', text: 'An invented intention for the whole Rosary, with a few more words than fit in one line', addedOn: '2026-12-20', state: 'active', changedAt: 2 },
        { id: '1766700000001-c', text: 'An invented intention that was answered', addedOn: '2026-11-02', state: 'answered', answeredOn: '2026-12-01', changedAt: 1 },
    ]),
};

const SACRED = { rosary_prayer_progress_sacred_prayers: step('sacred_prayers', 3).rosary_prayer_progress_sacred_prayers };

const YEAR_READ = { bible_start_date: '2025-11-01', bible_completed_days: JSON.stringify(Array.from({ length: 365 }, (_, index) => index + 1)) };
/** The first text of the Bible arrives, the others and the Daily Readings do not. */
const someTextsAreMissing = async (context: BrowserContext) => {
    await context.route(BIBLE_BOOK, (route) => (route.request().url().includes('GEN') ? route.fallback() : route.abort()));
    await context.route(/\/api\/readings/, (route) => route.abort());
};
const DAYS_OPEN = { bible_start_date: '2026-12-12', bible_completed_days: '[1,2,3,4,5,6]', bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}' };
const FIRST_DAY = { bible_start_date: TODAY, bible_completed_days: '[]', bible_completed_chapters: '{}', bible_chapter_chunk_progress: '{}' };

const VIEWS: Record<string, View> = {
    // ─── The Rosary ───
    'rosary-home': { address: 'home', whole: true },
    'rosary-home-last-night': { address: 'home', data: step('glorious', 40, LAST_NIGHT), whole: true },
    mysteries: { address: 'mysteries', whole: true },
    'mysteries-question': { address: 'mysteries', open: (page, t) => button(page, t.clearAll).click() },
    prayers: { address: 'prayers', whole: true },
    progress: { address: 'progress', whole: true },
    'progress-day': { address: 'progress', open: (page) => page.getByRole('button', { name: /^20 (December|Diciembre),/ }).click() },
    'rosary-complete': { address: 'home', data: step('glorious', 91), open: (page, t) => button(page, t.pray).click() },

    'prayer-intro': prayer(1),
    'prayer-creed': prayer(3),
    'prayer-announcement': prayer(6),
    'prayer-hail-mary': prayer(12),
    'prayer-three-hail-marys': prayer(83),
    'prayer-litany': prayer(87),
    'prayer-closing': prayer(89),
    'prayer-text-hidden': prayer(12, 'cinematic', { open: hideText }),
    'prayer-largest-text': prayer(12, 'cinematic', { fontSize: 'xl', sizes: PHONE }),
    'prayer-litany-largest-text': prayer(87, 'cinematic', { fontSize: 'xl', sizes: PHONE }),
    'prayer-voice': prayer(12, 'cinematic', { data: { ...step('glorious', 12), ...SILENT_FRUIT }, open: startVoice }),
    'prayer-litany-voice': prayer(87, 'cinematic', { open: startVoice }),
    'prayer-litany-recorded': prayer(87, 'cinematic', {
        recordings: true,
        open: async (page, t, language) => {
            await startRecording(page, t, language);
            await finishClip(page);
            await expect.poll(() => clipNow(page, language)).not.toBeNull();
        },
    }),

    'classic-intro': prayer(1, 'classic', { whole: true }),
    'classic-creed': prayer(3, 'classic', { whole: true }),
    'classic-announcement': prayer(6, 'classic', { whole: true }),
    'classic-hail-mary': prayer(12, 'classic', { whole: true }),
    'classic-three-hail-marys': prayer(83, 'classic', { whole: true }),
    'classic-litany': prayer(87, 'classic'),
    'classic-closing': prayer(89, 'classic', { whole: true }),
    'classic-text-hidden': prayer(12, 'classic', { open: hideText }),
    'classic-largest-text': prayer(12, 'classic', { fontSize: 'xl', sizes: PHONE, whole: true }),
    'classic-voice': prayer(12, 'classic', { data: { ...step('glorious', 12), ...SILENT_FRUIT }, open: startVoice }),
    'prayer-options': prayer(12, 'cinematic', { sizes: PHONE, open: openOptions }),
    'prayer-intentions': prayer(5, 'cinematic', { sizes: PHONE, data: { ...step('glorious', 5), ...INTENTIONS } }),
    'mystery-announced': prayer(6, 'cinematic', { sizes: PHONE, data: { ...step('glorious', 6), ...INTENTIONS }, open: startVoice }),
    'mini-player': prayer(12, 'cinematic', {
        sizes: PHONE,
        open: async (page, t) => {
            await startVoice(page, t);
            await page.goBack();
            await button(page, t.mysteries).click();
        },
    }),
    intentions: prayer(5, 'cinematic', {
        sizes: PHONE,
        data: { ...step('glorious', 5), ...INTENTIONS },
        open: (page) => page.getByRole('button', { name: /^(Edit your intentions|Editar tus intenciones)$/ }).click(),
    }),
    'old-player': prayer(12, 'cinematic', { sizes: PHONE, data: { ...step('glorious', 12), prayer_engine_v2: 'false' } }),

    // ─── The other tabs ───
    'first-screen': { address: 'prayer-selection', whole: true },
    'first-screen-largest-text': { address: 'prayer-selection', fontSize: 'xl', sizes: PHONE, whole: true },
    'sacred-prayers': { address: 'sacred-prayers', layout: 'cinematic', data: SACRED },
    'sacred-prayers-classic': { address: 'sacred-prayers', layout: 'classic', data: SACRED },
    'sacred-progress': { address: 'sacred-prayers', layout: 'classic', data: SACRED, open: (page, t) => button(page, t.progress).click() },
    'sacred-complete': { address: 'prayer-selection', data: step('sacred_prayers', 12), open: (page) => page.getByRole('button', { name: /SACRED PRAYERS|ORACIONES SAGRADAS/ }).click() },
    'daily-readings': { address: 'daily-readings', whole: true },
    'daily-readings-largest-text': { address: 'daily-readings', fontSize: 'xl', sizes: PHONE, whole: true },
    'daily-readings-reader': { address: 'daily-readings', open: (page) => page.locator('.readings-part-open').first().click() },
    'daily-readings-playing': { address: 'daily-readings', sizes: PHONE, open: async (page) => { await takeOverSpeech(page); await page.locator('.readings-listen').click(); } },
    'bible-in-year': { address: 'bible-in-year', whole: true },
    'bible-progress': { address: 'bible-in-year', open: (page, t) => button(page, t.bibleProgress).click() },
    'bible-largest-text': { address: 'bible-in-year', fontSize: 'xl', sizes: PHONE, whole: true },
    'bible-days-open': { address: 'bible-in-year', data: DAYS_OPEN, sizes: PHONE, whole: true },
    'bible-catch-up': { address: 'bible-in-year', data: DAYS_OPEN, open: (page) => page.locator('.bible-waiting button').click() },
    'bible-reader': { address: 'bible-in-year', open: (page) => page.locator('.bible-chapter').first().click() },
    'bible-reader-largest-text': { address: 'bible-in-year', fontSize: 'xl', sizes: PHONE, open: (page) => page.locator('.bible-chapter').first().click() },
    'bible-reader-voice': {
        address: 'bible-in-year',
        open: async (page) => {
            await takeOverSpeech(page);
            await page.locator('.bible-chapter').first().click();
            await page.getByRole('button', { name: /^(Listen|Escuchar)$/ }).click();
        },
    },
    'bible-playing': { address: 'bible-in-year', sizes: PHONE, open: async (page) => { await takeOverSpeech(page); await page.locator('.bible-day-listen').click(); } },
    'bible-year-read': { address: 'bible-in-year', data: YEAR_READ, sizes: PHONE, whole: true },
    'first-screen-bible-year-read': { address: 'prayer-selection', data: YEAR_READ, sizes: PHONE, whole: true },
    'bible-text-missing': { address: 'bible-in-year', data: FIRST_DAY, prepare: someTextsAreMissing, sizes: PHONE, whole: true },
    'daily-readings-missing': { address: 'daily-readings', prepare: someTextsAreMissing, sizes: PHONE, whole: true },
    'inspiration-ai': { address: 'inspiration-ai', whole: true },
    'a-screen-that-failed': {
        address: 'mysteries',
        prepare: (context) => context.route(/\/src\/components\/MysteriesScreen\.tsx(\?|$)/, (route) =>
            route.fulfill({ contentType: 'text/javascript', body: "export default () => { throw new Error('Broken on purpose'); };" })),
    },

    // ─── Windows ───
    'learn-more': { address: 'home', open: (page, t) => button(page, t.learnMore).click() },
    'learn-more-mystery': prayer(12, 'cinematic', { open: (page, t) => button(page, t.learnMore).click() }),
    'learn-more-reflection': prayer(12, 'cinematic', {
        open: async (page, t) => {
            await button(page, t.learnMore).click();
            await button(page, t.reflection).click();
        },
    }),
    'learn-more-ai': prayer(12, 'cinematic', {
        open: async (page, t) => {
            await button(page, t.learnMore).click();
            await button(page, t.aiTab).click();
        },
    }),
    'church-day': { address: 'prayer-selection', open: (page) => page.locator('.liturgical-open').click() },
    'church-day-largest-text': { address: 'prayer-selection', fontSize: 'xl', sizes: PHONE, open: (page) => page.locator('.liturgical-open').click() },
    'church-month': { address: 'prayer-selection', open: async (page) => { await page.locator('.liturgical-open').click(); await page.getByRole('button', { name: /^(Month|Mes)$/ }).click(); } },
    'ai-chat': { address: 'prayer-selection', open: (page, t) => button(page, t.ai).click() },
    'ai-saved': {
        address: 'prayer-selection',
        open: async (page, t) => {
            await button(page, t.ai).click();
            await line(page, t.saved).click();
        },
    },
    'ai-topics': { address: 'daily-readings', open: (page, t) => button(page, t.ai).click() },
    settings: { address: 'home', open: openSettings },
    'settings-below': {
        address: 'home',
        open: async (page, t) => {
            await openSettings(page, t);
            await button(page, t.version).scrollIntoViewIfNeeded();
        },
    },
    'settings-data': inSettings('data'),
    'settings-text-size': inSettings('textSize'),
    'settings-announcement': inSettings('announcement'),
    'settings-silence': { ...inSettings('silence'), sizes: PHONE },
    'settings-dates': inSettings('dates'),
    'settings-voices': inSettings('voices'),
    'settings-offline': inSettings('offline'),
    'settings-bible-plan': { ...inSettings('biblePlan'), data: { bible_plan: 'gospel-2027' } },
    'settings-offline-bible': { ...inSettings('offlineBible'), sizes: PHONE },
    'settings-version': inSettings('version'),
    'settings-import': inData('import'),
    'settings-restore-points': inData('restore'),
    'settings-past-journeys': inData('journeys'),
};

// ─── Taking the pictures ───────────────────────────────────────────────────

/**
 * A plain picture of the same shape stands in for each painting. The paintings do not belong to the styles,
 * and with them the pictures would take up 50 MB. Its white sides are the hardest background for the letters.
 */
const PLAIN_ART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" SIZE>
    <rect width="100" height="100" fill="#fff"/><rect x="12" width="76" height="60" fill="#d8c08a"/><rect x="12" y="60" width="76" height="40" fill="#31435c"/>
</svg>`;
const ART_SIZES: [part: RegExp, width: number, height: number][] = [[/-sm\.webp$/, 480, 480], [/-md\.webp$/, 800, 800], [/./, 1024, 1024]];
async function showPlainArt(context: BrowserContext) {
    // With REAL_ART=1 the paintings are shown, for someone who wants to look at the pictures
    if (process.env.REAL_ART) return;
    await context.route(/\/images\/(mysteries\/|intro-prayers|closing-prayers|stained_glass)/, (route) => {
        const [, width, height] = ART_SIZES.find(([part]) => part.test(new URL(route.request().url()).pathname))!;
        return route.fulfill({ contentType: 'image/svg+xml', body: PLAIN_ART.replace('SIZE', `width="${width}" height="${height}"`) });
    });
}

const VERSION = { hash: 'abc1234', date: '2026-12-20', message: 'An invented version', timestamp: '2026-12-20T18:00:00.000Z', environment: 'production' };

/** All movement ends at once. A click on a button that still moves can scroll the page, and then the picture differs. */
const NO_MOVEMENT = '*, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0s !important; transition-duration: 1ms !important; transition-delay: 0s !important; }';

/** All letters are there before a view is opened. Letters that arrive late are laid out a little differently. */
const loadLetters = (page: Page) => page.evaluate(() => Promise.all([...document.fonts].map((font) => font.load())).then(() => undefined));

/** Everything that is on its way has arrived, and short messages are gone. */
async function settle(page: Page) {
    await page.waitForLoadState('networkidle');
    await page.clock.runFor(4000);
    await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter((image) => image.complete).map((image) => image.decode().catch(() => undefined)));
        await document.fonts.ready;
    });
}

async function prepare(context: BrowserContext, language: Language, { data, layout = 'cinematic', fontSize = 'normal' }: View) {
    const stored: Record<string, string> = {
        ...heavyUser,
        ...data,
        rosary_language: language,
        rosary_settings: JSON.stringify({ ...JSON.parse(heavyUser.rosary_settings), language, fontSize, mysteryLayout: layout }),
    };
    delete stored.continuous_mode_active;
    await startWithData(context, stored);
    await context.route('**/version.json', (route) => route.fulfill({ json: VERSION }));
    await context.route('**/api/translate', (route) => route.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } }));
    await showPlainArt(context);
}

/** The view that shows each tab as it is when it is opened first. */
const TABS = {
    'prayer-selection': 'first-screen', 'daily-readings': 'daily-readings', 'bible-in-year': 'bible-in-year', 'inspiration-ai': 'inspiration-ai',
    'sacred-prayers': 'sacred-prayers', home: 'rosary-home', mysteries: 'mysteries', prayers: 'prayers', progress: 'progress',
};

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        test.use({ savedLanguage: language });

        test('every tab looks the same after all the others were opened', async ({ page, context }) => {
            await prepare(context, language, { data: SACRED });
            await page.setViewportSize({ width: 375, height: 812 });
            await page.goto('/#/prayer-selection');
            await page.addStyleTag({ content: NO_MOVEMENT });
            await loadLetters(page);
            const open = async (tab: string) => {
                await page.evaluate((address) => { window.location.hash = `#/${address}`; }, tab);
                await expect(page.locator('.loading-screen')).toHaveCount(0);
                await settle(page);
            };
            for (const tab of [...Object.keys(TABS), 'prayer']) await open(tab);
            for (const [tab, picture] of Object.entries(TABS)) {
                await open(tab);
                await expect.soft(page).toHaveScreenshot(`${picture}-${language}-375.webp`, { fullPage: VIEWS[picture].whole });
            }
        });

        for (const [name, view] of Object.entries(VIEWS)) {
            test.describe(() => {
                test.use({ recordings: view.recordings ?? false });

                test(name, async ({ page, context }) => {
                    await prepare(context, language, view);
                    if (view.recordings) await page.addInitScript(listenToClips, 'by hand');
                    await view.prepare?.(context);

                    for (const [width, height] of view.sizes ?? SIZES) {
                        await page.setViewportSize({ width, height });
                        // Another address each time, so that the page is really loaded again
                        await page.goto(`/?${width}#/${view.address}`);
                        await page.addStyleTag({ content: NO_MOVEMENT });
                        await loadLetters(page);
                        await expect(page.locator('.loading-screen')).toHaveCount(0);
                        await page.clock.runFor(1000);
                        await view.open?.(page, WORDS[language], language);
                        await settle(page);
                        await expect.soft(page).toHaveScreenshot(`${name}-${language}-${width}.webp`, { fullPage: view.whole });
                    }
                });
            });
        }
    });
}
