/** Phase 4.4: which day of the Bible plan is shown, and what happens after the last one. */
import type { BrowserContext, Page } from '@playwright/test';
import { BIBLE_BOOK, TODAY, bibleChapter, bibleChapters, bibleDay, bibleReader, daysAgo, expect, heavyUser, inventBible, listenToBible, settingsWindow, startWithData, stored, takeOverSpeech, test } from './app';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);

const WORDS = {
    en: { bible: 'BIBLE', year: '365 Days of Grace', again: 'Begin a new journey', keep: 'Keep reading', yes: 'Yes, begin', no: 'Keep my progress', back: 'Back', day: 'Day' },
    es: { bible: 'BIBLIA', year: '365 Días de Gracia', again: 'Comenzar un nuevo camino', keep: 'Seguir leyendo', yes: 'Sí, comenzar', no: 'Mantener mi progreso', back: 'Volver', day: 'Día' },
};
type Language = keyof typeof WORDS;

/** The Bible as it was read by someone who started so many days ago. */
const startBible = (context: BrowserContext, started: number, completed: number[], language: Language = 'en') =>
    startWithData(context, {
        ...heavyUser,
        rosary_settings: JSON.stringify({ language }),
        bible_start_date: daysAgo(started),
        bible_completed_days: JSON.stringify(completed),
        bible_completed_chapters: '{}',
        bible_chapter_chunk_progress: '{}',
    });
const bibleCard = (page: Page, language: Language = 'en') => page.locator('button.prayer-card', { hasText: WORDS[language].bible });
const bibleData = (page: Page) =>
    page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.startsWith('bible_')).sort()));

test.describe('T4.4.1: the day of the plan', () => {
    const cases: [name: string, started: number, completed: number[], day: number, card: string][] = [
        ['200 days read, started long ago', 417, upTo(200), 201, 'Go on with day 201 • 165 days to read'],
        ['nothing read, started 800 days ago', 800, [], 1, 'Go on with day 1 • 365 days to read'],
        ['only the last day is missing, a year and a day later', 366, upTo(364), 365, 'Go on with day 365'],
        ['the last day is today', 364, upTo(364), 365, 'Day 365 of 365'],
        ['a start in the future', -10, [], 1, 'Day 1 of 365'],
    ];
    for (const [name, started, completed, day, card] of cases) {
        test(name, async ({ page, context }) => {
            await startBible(context, started, completed);
            await page.goto('/');
            await expect(bibleCard(page)).toContainText(card);
            await expect(button(page, WORDS.en.keep)).toHaveCount(0);
            await bibleCard(page).click();
            await expect(bibleDay(page)).toHaveText(new RegExp(`Day ${day}$`));
            await expect(page.locator('.bible-reading').first()).toBeVisible();
            await expect(page.getByRole('heading', { name: WORDS.en.year })).toHaveCount(0);
        });
    }
});

/** As on the cards of the Rosary and of Daily Readings: nothing is left to read today. */
for (const [language, done] of [['en', 'Up to date'], ['es', 'Al día']] as const) {
    const cases: [name: string, started: number | null, completed: number[], more: Record<string, string>, hasCheck: boolean][] = [
        ['the first day was read', 0, [1], {}, true],
        ['all days up to today were read', 11, upTo(12), {}, true],
        ['today was not read yet', 11, upTo(11), {}, false],
        ['today was read, and a day before it is missing', 11, upTo(12).filter((day) => day !== 7), {}, false],
        ['the missed days wait since "Go on with today"', 11, [1, 2, 12], { bible_catch_up: JSON.stringify({ start_date: daysAgo(11), from_day: 12 }) }, true],
        ['the days that wait, and today was not read yet', 11, [1, 2], { bible_catch_up: JSON.stringify({ start_date: daysAgo(11), from_day: 12 }) }, false],
        ['it was never begun', null, [], {}, false],
    ];
    for (const [name, started, completed, more, hasCheck] of cases) {
        test(`the check on the card of the Bible, ${language}: ${name}`, async ({ page, context }) => {
            await startBible(context, started ?? 0, completed, language);
            await context.addInitScript(([more, isBegun]) => {
                for (const [key, value] of Object.entries(more)) localStorage.setItem(key, value);
                if (!isBegun) localStorage.removeItem('bible_start_date');
            }, [more, started !== null] as const);
            await page.goto('/');
            await expect(bibleCard(page, language)).toBeVisible();
            await expect(bibleCard(page, language).getByRole('img', { name: done, exact: true })).toHaveCount(hasCheck ? 1 : 0);
            await expect(bibleCard(page, language).locator('.card-chevron')).toHaveCount(hasCheck ? 0 : 1);
        });
    }
}

for (const language of ['en', 'es'] as const) {
    test.describe(`T4.4.1: all 365 days read, ${language}`, () => {
        const t = WORDS[language];

        for (const started of [100, 364, 365, 370, 800]) {
            test(`started ${started} days ago: Home and the Bible celebrate`, async ({ page, context }) => {
                await startBible(context, started, upTo(365), language);
                await page.goto('/');
                await expect(page.locator('button.prayer-card')).toHaveCount(5);
                await expect(page.getByRole('heading', { name: t.year })).toBeVisible();
                await expect(bibleCard(page, language)).not.toContainText(/\d{3} (of|de) 365/);
                await bibleCard(page, language).click();
                await expect(page.locator('.bible-screen-wrapper').getByRole('heading', { name: t.year })).toBeVisible();
                await expect(bibleDay(page)).toHaveText(new RegExp(`${t.day} 365$`));
            });
        }

        test('Keep reading opens the last day, and nothing changes', async ({ page, context }) => {
            await startBible(context, 417, upTo(365), language);
            await page.goto('/');
            const before = await bibleData(page);
            await button(page, t.keep).click();
            await expect(bibleDay(page)).toHaveText(new RegExp(`${t.day} 365$`));
            await expect(page.locator('.bible-reading').first()).toBeVisible();
            await expect(page.getByRole('heading', { name: t.year }), 'it was read already').toHaveCount(0);

            await button(page, t.back).click();
            await bibleCard(page, language).click();
            await expect(page.getByRole('heading', { name: t.year })).toBeVisible();
            await button(page, t.keep).click();
            await expect(page.getByRole('heading', { name: t.year })).toHaveCount(0);
            await expect(bibleDay(page)).toHaveText(new RegExp(`${t.day} 365$`));
            expect(await bibleData(page)).toBe(before);
        });

        for (const place of ['Home', 'the Bible'] as const) {
            test(`Begin a new journey, from ${place}: asks first, and keeps everything that was read`, async ({ page, context }) => {
                await startBible(context, 417, upTo(365), language);
                await page.goto('/');
                if (place === 'the Bible') await bibleCard(page, language).click();
                const before = await bibleData(page);
                await button(page, t.again).click();
                await page.getByRole('dialog').getByRole('button', { name: t.no }).click();
                expect(await bibleData(page)).toBe(before);

                await button(page, t.again).click();
                await page.getByRole('dialog').getByRole('button', { name: t.yes }).click();
                await expect(page.getByRole('heading', { name: t.year })).toHaveCount(0);
                if (place === 'Home') await expect(bibleCard(page, language)).toContainText(language === 'es' ? 'Día 1 de 365' : 'Day 1 of 365');
                else await expect(bibleDay(page)).toHaveText(new RegExp(`${t.day} 1$`));

                expect(await page.evaluate(() => localStorage.getItem('bible_start_date'))).toBe(TODAY);
                expect(await stored(page, 'bible_completed_days')).toBeNull();
                expect(await stored(page, 'bible_backup_days'), 'the year that was read is in the safety copy').toEqual(upTo(365));
                expect((await stored(page, 'bible_completion_history')).at(-1)).toEqual({ start_date: daysAgo(417), completion_date: TODAY });
            });
        }
    });
}

test.describe('T4.4.3: a chapter counts when its last part has finished', () => {
    const open = async (page: Page, context: BrowserContext) => {
        await startBible(context, 0, []);
        await inventBible(context, { 'GEN 1': ['Invented one.', 'Invented two.'], 'GEN 2': ['Invented three.'], 'PSA 19': ['Invented psalm.'] });
        await page.goto('/#/bible-in-year');
        await expect(listenToBible(page)).toBeEnabled();
        return takeOverSpeech(page);
    };

    test('not when it begins, and also after the screen was left', async ({ page, context }) => {
        const voice = await open(page, context);
        await listenToBible(page).click();
        await voice.finishUntil(/Invented two/);
        expect(await voice.now()).toMatch(/Invented two/);
        expect(await stored(page, 'bible_completed_chapters')).toEqual({});
        await voice.finish();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1'] });

        await voice.finishUntil(/Invented psalm/);
        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(bibleCard(page)).toBeVisible();
        expect(await stored(page, 'bible_completed_days')).toEqual([]);
        await voice.finish();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: ['Genesis 1', 'Genesis 2', 'Psalms 19'] });
        expect(await stored(page, 'bible_completed_days')).toEqual([1]);
    });

    test('stopped in its last part: that part is read again', async ({ page, context }) => {
        const voice = await open(page, context);
        await listenToBible(page).click();
        await voice.finishUntil(/Invented two/);
        await listenToBible(page).click();
        await expect(listenToBible(page)).toHaveText(/^Go on/);
        expect(await voice.now()).toBeNull();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({});
        await listenToBible(page).click();
        expect(await voice.now(), 'after a pause').toMatch(/Invented two/);
        await button(page, 'Stop and close').click();
        await expect(page.locator('.bible-bar')).toHaveCount(0);
        await listenToBible(page).click();
        expect(await voice.now(), 'after it was closed').toMatch(/Invented two/);
    });
});

for (const [read, other, saved, rest] of [
    ['en', 'es', 'Genesis 1', ['Génesis 2', 'Salmos 19']],
    ['es', 'en', 'Génesis 1', ['Genesis 2', 'Psalms 19']],
] as const) {
    test(`T4.4.3: what was read in one language counts in the other, ${read} to ${other}`, async ({ page, context }) => {
        const done = page.locator('.bible-day-percent');
        await startBible(context, 0, [], read);
        await inventBible(context, { 'GEN 1': ['Invented one.'], 'GEN 2': ['Invented two.'], 'PSA 19': ['Invented psalm.'] });
        await page.goto('/#/bible-in-year');
        await bibleChapter(page, saved).click();
        await button(page, read === 'es' ? 'Leído, seguir con Génesis 2' : 'Read, on to Genesis 2').click();
        await page.keyboard.press('Escape');
        await expect(done).toHaveText(/33%/);

        await page.evaluate((language) => localStorage.setItem('rosary_settings', JSON.stringify({ language })), other);
        await page.reload();
        await expect(bibleChapter(page, rest[0])).toBeVisible();
        await expect(done).toHaveText(/33%/);
        expect(await stored(page, 'bible_completed_chapters'), 'the saved name stays').toEqual({ 1: [saved] });

        // Quick play goes on with the second chapter, and then all of the day was read
        const voice = await takeOverSpeech(page);
        await listenToBible(page).click();
        await voice.finishUntil(/Invented/);
        expect(await voice.now()).toMatch(/Invented two/);
        await voice.finishUntil(/Invented psalm/);
        await voice.finish();
        expect(await stored(page, 'bible_completed_chapters')).toEqual({ 1: [saved, ...rest] });
        expect(await stored(page, 'bible_completed_days')).toEqual([1]);
    });
}

/** Phase 4.2: the Bible is inside the app. */
test.describe('T4.2.4: the Bible without internet', () => {
    /** Yesterday the app was opened for a moment, and Home was all that was seen. */
    const wasOpenYesterday = async (page: Page, context: BrowserContext, language: Language) => {
        await startBible(context, 0, [], language);
        await page.goto('/');
        await expect(bibleCard(page, language)).toBeVisible();
        const kept = () => page.evaluate(async () => (await (await caches.open('bible-v1')).keys()).length);
        expect(await kept(), 'the first screen comes first').toBe(0);
        await page.clock.runFor(6000);
        await expect.poll(kept).toBeGreaterThan(1);
        await context.route(/\/bible\/v1\//, (route) => route.abort());
        await context.clock.setSystemTime('2026-12-24T09:00:00-06:00');
    };

    for (const language of ['en', 'es'] as const) {
        test(`the readings of today open, if the app was used yesterday, ${language}`, async ({ page, context }) => {
            await wasOpenYesterday(page, context, language);
            await page.evaluate(() => localStorage.setItem('bible_completed_days', '[1]'));
            await page.reload();
            await bibleCard(page, language).click();
            await expect(bibleDay(page)).toHaveText(new RegExp(`${WORDS[language].day} 2$`));
            const names = language === 'es' ? ['Génesis 3', 'Génesis 4', 'Salmos 104'] : ['Genesis 3', 'Genesis 4', 'Psalms 104'];
            await expect.poll(() => bibleChapters(page)).toEqual(names);
            await bibleChapter(page, names[0]).click();
            await expect(bibleReader(page)).toContainText('Invented chapter.');
        });

        test(`the whole Bible can be downloaded and removed, ${language}`, async ({ page, context }) => {
            const isSpanish = language === 'es';
            await startBible(context, 0, [], language);
            await page.goto('/#/bible-in-year');
            await button(page, isSpanish ? 'Configuración' : 'Settings').click();
            await settingsWindow(page).getByRole('button', { name: isSpanish ? 'Descargar toda la Biblia' : 'Download the whole Bible' }).click();
            const [download, remove, sure, spanish] = isSpanish ? ['Descargar', 'Eliminar', 'Toca otra vez para eliminar', 'Español'] : ['Download', 'Remove', 'Tap again to remove', 'Spanish'];
            await expect(page.locator('.audio-window-part').first()).toContainText(isSpanish ? '5,6 MB' : '5.6 MB');
            await button(page, `${download}: ${spanish}`).click();
            await expect(button(page, `${remove}: ${spanish}`)).toBeVisible();
            const kept = () => page.evaluate(async () => (await (await caches.open('bible-v1')).keys()).filter(({ url }) => url.includes('/es/')).length);
            expect(await kept()).toBe(73);
            await button(page, `${remove}: ${spanish}`).click();
            await button(page, `${sure}: ${spanish}`).click();
            await expect(button(page, `${download}: ${spanish}`)).toBeVisible();
            expect(await kept()).toBe(0);
        });

        test(`says which Bible it is, and that it is not the text of the Mass, ${language}`, async ({ page, context }) => {
            await startBible(context, 0, [], language);
            await page.goto('/#/bible-in-year');
            const source = page.locator('.bible-source');
            await expect(source.getByRole('link')).toHaveText(language === 'es' ? 'Fuente: Santa Biblia libre, eBible.org' : 'Source: World English Bible, eBible.org');
            await expect(source.getByRole('link')).toHaveAttribute('href', `https://ebible.org/details.php?id=${language === 'es' ? 'spabll' : 'eng-web-c'}`);
            await source.getByRole('button').click();
            await expect(source).toContainText(language === 'es' ? 'No es la traducción que se lee en la Misa.' : 'It is not the translation that is read at Mass.');
        });
    }
});

test.describe('T4.2.3: days that were wrong before open the right text', () => {
    // The real books: only the names and the first words are looked at
    for (const language of ['en', 'es'] as const) {
        for (const [day, titles] of [
            [96, null], [192, null], [245, null],
            [275, ['EST 3']], [276, ['EST 4']], [277, ['EST 5', 'EST 6', 'EST 7']], [278, ['EST 8']], [279, ['EST 9', 'EST 10']], [280, ['EST 10', 'EST 1:1']],
            [320, ['LUK 20', 'LUK 21', 'LUK 22:1-38']], [321, ['LUK 22:39-71', 'LUK 23', 'LUK 24']], [357, ['2JN 1', '3JN 1']],
        ] as const) {
            test(`day ${day}, ${language}`, async ({ page, context }) => {
                await context.unroute(BIBLE_BOOK);
                await startBible(context, day - 1, upTo(day - 1), language);
                await page.goto('/#/bible-in-year');
                await expect(bibleDay(page)).toHaveText(new RegExp(` ${day}$`));
                await expect(page.locator('.bible-reading').first()).toBeVisible();
                await expect(page.locator('.missing-text')).toHaveCount(0);
                const names = { EST: ['Esther', 'Ester'], LUK: ['Luke', 'Lucas'], '2JN': ['2 John', '2 Juan'], '3JN': ['3 John', '3 Juan'] };
                const shown = await bibleChapters(page);
                for (const title of titles ?? []) {
                    const [id, place] = title.split(' ');
                    expect(shown).toContain(`${names[id as keyof typeof names][language === 'es' ? 1 : 0]} ${place}`);
                }
                expect(shown.length).toBeGreaterThan(1);
                for (const title of shown) {
                    await bibleChapter(page, title).click();
                    await expect(bibleReader(page).getByRole('heading', { name: title })).toBeVisible();
                    const words = await bibleReader(page).locator('.bible-reader-text').innerText();
                    expect(words).toMatch(/\p{L}.{20}/u);
                    expect(words).not.toMatch(/undefined|null|\[\d|###/);
                    await page.keyboard.press('Escape');
                }
                expect(await page.locator('.bible-container').innerText()).not.toMatch(/undefined|null|\[\d|###/);
            });
        }
    }
});

/** Asked for by the owner on December 27, 2026. */
for (const language of ['en', 'es'] as const) {
    test.describe(`what is said and shown of a day, ${language}`, () => {
        /** Day 322 is Acts 1, Romans 1 and Proverbs 26:24-26: each reading is one chapter, or a part of one. */
        const NAMES = language === 'es' ? ['Hechos, 1', 'Romanos, 1', 'Proverbios, 26, versículos 24 al 26'] : ['Acts, 1', 'Romans, 1', 'Proverbs, 26, verses 24 to 26'];
        const PLAYS: [name: string, address: string, play: (page: Page) => Promise<unknown>, names: string[]][] = [
            ['the whole day', '/#/bible-in-year', (page) => listenToBible(page).click(), NAMES],
            ['one reading', '/#/bible-in-year', (page) => button(page, language === 'es' ? 'Escuchar: Romanos' : 'Listen: Romans').click(), [NAMES[1]]],
            ['quick play on Home', '/', (page) => button(page, language === 'es' ? 'Escuchar la lectura de la Biblia' : 'Play Bible Reading').click(), NAMES],
        ];
        for (const [name, address, play, names] of PLAYS) {
            test(`${name}: the book and the chapter are said before each text`, async ({ page, context }) => {
                await startBible(context, 321, upTo(321), language);
                await page.goto(address);
                const voice = await takeOverSpeech(page);
                // The pause between two readings is a phrase without words. It ends by itself.
                await page.evaluate(() => {
                    const speak = window.speechSynthesis.speak;
                    window.speechSynthesis.speak = (utterance) => {
                        if (utterance.text.replace(/\u200B/g, '').trim()) speak(utterance);
                        else setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 1);
                    };
                });
                await play(page);
                const said: string[] = [];
                for (let part = 0; part < 30 && said.filter((words) => words.includes('Invented')).length < names.length; part++) {
                    await expect.poll(() => voice.now()).toBeTruthy();
                    said.push((await voice.now())!);
                    await voice.finish();
                }
                expect(said.flatMap((words, index) => (words.includes('Invented') ? [said[index - 1]] : []))).toEqual(names);
            });
        }

        test('the date at the top belongs to the day that is shown', async ({ page, context }) => {
            await startBible(context, 327, upTo(327), language);
            await page.goto('/#/bible-in-year');
            const top = bibleDay(page);
            await expect(top).toHaveText(language === 'es' ? 'miércoles, 23 de diciembreDía 328' : 'Wednesday, December 23Day 328');
            const choose = async (date: string, back = 0) => {
                await button(page, language === 'es' ? 'Ver progreso' : 'View Progress').click();
                for (let month = 0; month < back; month++) await page.getByRole('dialog').getByRole('button', { name: language === 'es' ? 'Mes anterior' : 'Previous month' }).click();
                await page.getByRole('dialog').getByText(date, { exact: true }).click();
            };
            await choose('21');
            await expect(top).toHaveText(language === 'es' ? 'lunes, 21 de diciembreDía 326' : 'Monday, December 21Day 326');
            await choose('30', 1);
            await expect(top).toHaveText(language === 'es' ? 'lunes, 30 de noviembreDía 305' : 'Monday, November 30Day 305');
        });

        test('without a start date, the date at the top is today', async ({ page, context }) => {
            await startWithData(context, { rosary_settings: JSON.stringify({ language }) });
            await page.goto('/#/bible-in-year');
            await expect(bibleDay(page)).toHaveText(language === 'es' ? 'miércoles, 23 de diciembreDía 1' : 'Wednesday, December 23Day 1');
        });
    });
}
