/** Opening Inspiration AI never erases the last inspiration. */
import { expect, startWithData, stored, test } from './app';

const LAST = {
    sermonAI_inputMode: 'readings',
    sermonAI_selectedReadingIdx: '3',
    sermonAI_lastOutput: 'An invented inspiration about hope.',
    sermonAI_lastOutput_translated: 'Una inspiración inventada sobre la esperanza.',
    sermonAI_lastOutput_originLang: 'en',
    sermonAI_lastOutput_id: '1766500000000',
};

for (const [name, reply, choice] of [
    ['the readings cannot be loaded', { status: 500, body: '' }, '3'],
    ['the day has fewer readings', { json: { readings: [{ title: 'Reading I', citation: 'Test 1:1', text: 'Invented reading.' }, { title: 'Gospel', citation: 'Test 2:2', text: 'Invented gospel.' }] } }, '0'],
] as const) {
    test(`it stays when ${name}`, async ({ page, context }) => {
        await startWithData(context, LAST);
        await context.route(/\/api\/readings/, (route) => route.fulfill({ ...reply, headers: { 'access-control-allow-origin': '*' } }));
        const loaded = page.waitForResponse(/\/api\/readings/);
        await page.goto('/#/inspiration-ai');
        await loaded;
        await expect(page.getByText(choice === '0' ? 'Reading I — Test 1:1' : 'No readings')).toBeVisible();
        await expect(page.getByText(LAST.sermonAI_lastOutput)).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('sermonAI_lastOutput'))).toBe(LAST.sermonAI_lastOutput);
        expect(await page.evaluate(() => localStorage.getItem('sermonAI_lastOutput_id'))).toBe(LAST.sermonAI_lastOutput_id);
        expect(String(await stored(page, 'sermonAI_selectedReadingIdx'))).toBe(choice);
    });
}

test('choosing another reading still starts a new one', async ({ page, context }) => {
    await startWithData(context, { ...LAST, sermonAI_selectedReadingIdx: '0' });
    await page.goto('/#/inspiration-ai');
    await expect(page.getByText(LAST.sermonAI_lastOutput)).toBeVisible();
    await page.locator('input[type=date]').first().evaluate((input) => {
        const date = input as HTMLInputElement;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(date, '2026-12-20');
        date.dispatchEvent(new Event('input', { bubbles: true }));
        date.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.getByText(LAST.sermonAI_lastOutput)).toHaveCount(0);
});
