/** Phase 4.5: the button with the colour of the day on Home, and "Today in the Church". The server is never asked: a call to it makes a test fail. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, heavyUser, startWithData, test } from './app';

const WORDS = {
    en: {
        open: 'Violet · Today in the Church', title: 'Today in the Church', close: 'Close', day: 'Today', month: 'Month', back: 'December 2026', rosary: /^The Rosary on Wednesday\s*Glorious Mysteries$/, readings: 'Open Daily Readings',
        date: 'Wednesday, December 23, 2026', name: 'Wednesday of the Fourth Week of Advent', saint: 'Saint John of Kanty', middle: /^Advent\s*November 29\s*to December 24$/, next: 'Next: Christmas Time, until January 10',
        passages: ['Malachi 3:1-4, 23-24', 'Psalm 25', 'Luke 1:57-66'],
        seasons: ['Advent until December 24', 'Christmas Time until January 10'],
        feasts: ['8 The Immaculate Conception of the Blessed Virgin Mary Tuesday · Solemnity', '12 Our Lady of Guadalupe Saturday · Feast', '25 The Nativity of the Lord Friday · Solemnity', '26 Saint Stephen Saturday · Feast', '27 The Holy Family of Jesus, Mary and Joseph Sunday · Feast', '28 The Holy Innocents Monday · Feast'],
        tile: 'Tuesday, December 8, The Immaculate Conception of the Blessed Virgin Mary, White', solemnity: 'Solemnity: one of the greatest days of the year', joyful: 'The Rosary on Tuesday',
        show: 'Show the saints of this month', hide: 'Hide the saints', saints: 'Saints in December', aSaint: /Saint Ambrose/, previous: 'Previous month', following: 'Next month',
        rose: 'Sunday, December 13, Third Sunday of Advent, Rose', easter: ['March 2027', 'Sunday, March 28, Easter Sunday, White'],
    },
    es: {
        open: 'Morado · Hoy en la Iglesia', title: 'Hoy en la Iglesia', close: 'Cerrar', day: 'Hoy', month: 'Mes', back: 'Diciembre de 2026', rosary: /^El Rosario del miércoles\s*Misterios Gloriosos$/, readings: 'Abrir Lecturas Diarias',
        date: 'Miércoles, 23 de diciembre de 2026', name: 'Miércoles de la cuarta semana de Adviento', saint: 'San Juan de Kety', middle: /^Adviento\s*del 29 de noviembre\s*al 24 de diciembre$/, next: 'Después: Tiempo de Navidad, hasta el 10 de enero',
        passages: ['Malaquías 3:1-4, 23-24', 'Salmo 25', 'Lucas 1:57-66'],
        seasons: ['Adviento hasta el 24 de diciembre', 'Tiempo de Navidad hasta el 10 de enero'],
        feasts: ['8 La Inmaculada Concepción de la Santísima Virgen María Martes · Solemnidad', '12 Nuestra Señora de Guadalupe Sábado · Fiesta', '25 La Natividad del Señor Viernes · Solemnidad', '26 San Esteban Sábado · Fiesta', '27 La Sagrada Familia de Jesús, María y José Domingo · Fiesta', '28 Los Santos Inocentes Lunes · Fiesta'],
        tile: 'Martes, 8 de diciembre, La Inmaculada Concepción de la Santísima Virgen María, Blanco', solemnity: 'Solemnidad: uno de los días más grandes del año', joyful: 'El Rosario del martes',
        show: 'Ver los santos de este mes', hide: 'Ocultar los santos', saints: 'Santos de diciembre', aSaint: /San Ambrosio/, previous: 'Mes anterior', following: 'Mes siguiente',
        rose: 'Domingo, 13 de diciembre, Tercer domingo de Adviento, Rosa', easter: ['Marzo de 2027', 'Domingo, 28 de marzo, Domingo de Pascua, Blanco'],
    },
};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const church = (page: Page) => page.locator('dialog.church-sheet');
const words = (text: string) => text.replace(/\s+/g, ' ').trim();
const rows = (page: Page) => church(page).locator('.church-row').evaluateAll((all) => all.map((row) => [...row.querySelectorAll('.church-tile, b, small')].map((part) => part.textContent).join(' ')));

for (const language of ['en', 'es'] as const) {
    test.describe(language, () => {
        const t = WORDS[language];
        const open = async (page: Page, more = {}) => {
            await startWithData(page.context(), { ...heavyUser, rosary_settings: JSON.stringify({ language, ...more }) });
            await page.context().route(/\/readings\/v1\/.*\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: readFileSync(`public${new URL(route.request().url()).pathname}`, 'utf8') }));
            await page.goto('/');
            await button(page, t.open).click();
            await expect(church(page).getByRole('heading', { name: t.title })).toBeVisible();
        };

        test('the day: its name, its season with the dates, its colour, the Mass and the Rosary', async ({ page }) => {
            await open(page);
            const day = church(page);
            await expect(day.locator('.church-date')).toHaveText(t.date);
            await expect(day.locator('.church-name')).toHaveText(t.name);
            await expect(day.locator('.church-wheel-middle')).toHaveText(t.middle, { useInnerText: true });
            await expect(day.locator('.church-wheel .is-today')).toHaveText(t.day);
            await expect(day.locator('.church-next')).toHaveText(t.next);
            await expect(day.locator('.church-also')).toContainText(t.saint);
            expect(words(await day.locator('.church-passages').innerText()).split(' · ')).toEqual(t.passages);
            await expect(day.locator('.church-rosary')).toHaveText(t.rosary, { useInnerText: true });
        });

        test('from the day to the readings and to the Rosary, and back to Home', async ({ page }) => {
            await open(page);
            await button(page, t.readings).click();
            await expect(page).toHaveURL(/#\/daily-readings$/);
            await expect(page.locator('.readings-day-title')).toHaveText(t.name);
            await expect(page.locator('dialog[open]')).toHaveCount(0);
            await page.goBack();
            await expect(page.locator('button.prayer-card')).toHaveCount(5);
            await expect(page.locator('dialog[open]')).toHaveCount(0);
            await button(page, t.open).click();
            await church(page).locator('.church-rosary').click();
            await expect(page).toHaveURL(/#\/home$/);
            await expect(page.locator('dialog[open]')).toHaveCount(0);
        });

        test('the month: its seasons, its feasts, and the saints only when they are asked for', async ({ page }) => {
            await open(page);
            await button(page, t.month).click();
            const month = church(page);
            await expect(month.locator('.church-month-head h3')).toHaveText(t.back);
            await expect(month.locator('.church-seasons li')).toHaveText(t.seasons);
            expect(await rows(page)).toEqual(t.feasts);
            await expect(month.locator('.church-tiles button')).toHaveCount(31);
            await expect(month.locator('[aria-current="date"]')).toHaveText('23');
            await expect(button(page, t.rose)).toHaveCount(1);

            await expect(month.getByText(t.aSaint)).toHaveCount(0);
            await button(page, t.show).click();
            await expect(month.getByText(t.saints)).toBeVisible();
            await expect(month.getByText(t.aSaint)).toHaveCount(1);
            await button(page, t.hide).click();
            await expect(month.getByText(t.aSaint)).toHaveCount(0);

            for (let months = 0; months < 3; months++) await button(page, t.following).click();
            await expect(month.locator('.church-month-head h3')).toHaveText(t.easter[0]);
            await expect(button(page, t.easter[1])).toHaveCount(1);
        });

        for (const [way, goBack] of Object.entries({
            'the button': (page: Page) => button(page, t.back).click(),
            'Back on the phone': (page: Page) => page.goBack(),
            Escape: (page: Page) => page.keyboard.press('Escape'),
        })) {
            test(`a day of the month opens, and ${way} leads back to the same place in the month`, async ({ page }) => {
                await open(page);
                await button(page, t.month).click();
                const body = church(page).locator('.ui-window-body');
                const feast = church(page).locator('.church-row').last();
                await feast.scrollIntoViewIfNeeded();
                const place = await body.evaluate((element) => element.scrollTop);
                expect(place).toBeGreaterThan(50);
                await feast.click();
                await expect(church(page).locator('.church-date')).toContainText('28');
                expect(await body.evaluate((element) => element.scrollTop), 'a day begins at its top').toBe(0);
                // Another day is only to be looked at
                await expect(button(page, t.readings)).toHaveCount(0);
                await expect(church(page).locator('.church-wheel .is-today')).toHaveCount(0);

                await goBack(page);
                await expect(church(page).locator('.church-month-head h3')).toHaveText(t.back);
                await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBe(place);
                await page.keyboard.press('Escape');
                await expect(page.locator('dialog[open]')).toHaveCount(0);
                await expect(page.locator('button.prayer-card')).toHaveCount(5);
            });
        }

        test('a day touched in the calendar, and the X closes everything', async ({ page }) => {
            await open(page);
            await button(page, t.month).click();
            await button(page, t.tile).click();
            await expect(church(page).getByText(t.solemnity)).toBeVisible();
            await expect(church(page).getByText(t.joyful)).toBeAttached();
            await button(page, t.close).click();
            await expect(page.locator('dialog[open]')).toHaveCount(0);
            await expect(page).toHaveURL(/#\/prayer-selection$|\/$/);
            // And it begins with today again
            await button(page, t.open).click();
            await expect(church(page).locator('.church-date')).toHaveText(t.date);
        });

        test('the calendar begins in January 2026 and ends in December 2028', async ({ page, context }) => {
            await context.clock.setSystemTime('2028-11-30T09:00:00-06:00');
            await startWithData(context, { rosary_settings: JSON.stringify({ language }) });
            await page.goto('/');
            await page.locator('.liturgical-open').click();
            await button(page, t.month).click();
            await expect(button(page, t.following)).toBeEnabled();
            await button(page, t.following).click();
            await expect(button(page, t.following)).toBeDisabled();
            await expect(church(page).locator('.church-row').first()).toBeVisible();
        });

        test('in a year without a calendar, the season and the colour are still right', async ({ page, context }) => {
            await context.clock.setSystemTime('2029-02-14T09:00:00-06:00'); // Ash Wednesday
            await startWithData(context, { rosary_settings: JSON.stringify({ language }) });
            await page.goto('/');
            await button(page, t.open).click();
            await expect(church(page).locator('.church-wheel-middle strong')).toHaveText(language === 'en' ? 'Lent' : 'Cuaresma');
            await expect(church(page).locator('.church-name')).toHaveCount(0);
        });

        test('everything can be read: 4.5 to 1 on every day of the year, and the letters of the wheel', async ({ page }) => {
            await open(page);
            const weak = () => church(page).evaluate((dialog) => {
                const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
                const light = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
                const luminance = ([r, g, b]: Uint8ClampedArray) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
                /** The colours on top of each other, from the window to the element. */
                const mixed = (...colours: string[]) => { for (const colour of colours) { canvas.fillStyle = colour; canvas.fillRect(0, 0, 1, 1); } return canvas.getImageData(0, 0, 1, 1).data; };
                const found: string[] = [];
                let looked = 0;
                for (const element of dialog.querySelectorAll<HTMLElement>('.ui-window-body *')) {
                    if (![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()) || element.closest(':disabled')) continue;
                    looked++;
                    const behind: string[] = [];
                    for (let one: Element | null = element; one && one !== dialog; one = one.parentElement) behind.unshift(getComputedStyle(one).backgroundColor);
                    const { color, fill } = getComputedStyle(element);
                    // The gold light at the top of the window is never lighter than this
                    const ground = ['#2A2A2A', ...behind];
                    const [a, b] = [luminance(mixed(...ground)), luminance(mixed(...ground, element.closest('svg') ? fill : color))].sort((x, y) => y - x);
                    if ((a + 0.05) / (b + 0.05) < 4.5) found.push(`${element.className} "${element.textContent!.slice(0, 20)}" ${((a + 0.05) / (b + 0.05)).toFixed(2)}`);
                }
                return looked > 30 ? found : [`only ${looked} looked at`];
            });
            expect(await weak()).toEqual([]);
            await button(page, t.month).click();
            await button(page, t.show).click();
            const found = new Set<string>();
            for (let months = 0; months < 12; months++) {
                for (const one of await weak()) found.add(one);
                await button(page, t.following).click();
            }
            expect([...found]).toEqual([]);
        });

        test('with the largest text nothing is wider than the screen', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 740 });
            await open(page, { fontSize: 'xl' });
            const tooWide = () => church(page).evaluate((dialog) => [...dialog.querySelectorAll('.ui-window-body *')].filter((one) => one.getBoundingClientRect().width > 0 && (one.getBoundingClientRect().right > innerWidth || one.getBoundingClientRect().left < 0)).map((one) => `${one.tagName} ${one.textContent!.slice(0, 20)}`));
            expect(await tooWide()).toEqual([]);
            await button(page, t.month).click();
            await button(page, t.show).click();
            expect(await tooWide()).toEqual([]);
        });
    });
}

/** Asked for by the owner on January 1, 2027: the eyes went straight to the white of the button and of the checkmarks. */
for (const [colour, day] of Object.entries({ white: '2027-01-02', green: '2027-01-20', violet: '2027-02-14', red: '2027-01-21', rose: '2026-12-13' })) {
    test(`on a ${colour} day, the button and the checkmarks on Home are as quiet as the small text of the cards`, async ({ page, context }) => {
        await context.clock.setSystemTime(`${day}T09:00:00-06:00`);
        await startWithData(context, {
            bible_start_date: day, bible_completed_days: '[1]', dailyReadings_history: JSON.stringify([day]),
            sacred_last_completed: day, sacred_prayer_history: JSON.stringify([{ date: day }]), rosary_last_completed: day, rosary_prayer_history: JSON.stringify([{ date: day, mysteryType: 'joyful' }]),
        });
        await page.goto('/');
        await expect(page.locator('.done-mark')).toHaveCount(4);
        const light = await page.evaluate(() => {
            const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
            /** How light a colour is on the blue of the cards, from 0 to 1. */
            const on = (color: string, opacity = 1) => {
                canvas.globalAlpha = 1; canvas.fillStyle = '#1B2543'; canvas.fillRect(0, 0, 1, 1);
                canvas.globalAlpha = opacity; canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1);
                const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
            const shown = (selector: string, inner: string) => on(getComputedStyle(document.querySelector(`${selector} ${inner}`)!)[inner === 'path' ? 'fill' : 'stroke'], Number(style(selector).opacity));
            return {
                ground: on('transparent'), small: on(style('.card-subtitle').color), words: on(style('.liturgical-open').color),
                vestment: shown('.liturgical-open .church-vestment', 'path'), mark: shown('.done-mark', 'svg'), glow: style('.done-mark').boxShadow,
            };
        });
        expect(light.words).toBeCloseTo(light.small, 2);
        for (const one of [light.vestment, light.mark]) {
            expect(one).toBeLessThan(light.small);
            expect((one + 0.05) / (light.ground + 0.05), 'and still easy to see').toBeGreaterThanOrEqual(3);
        }
        expect(light.glow).toBe('none');
    });
}
