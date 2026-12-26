import { defineConfig } from '@playwright/test';
import { APP_URL } from './e2e/app-url';

/**
 * End-to-end tests for the Rosary gate, on a phone-sized screen.
 * They start their own dev server on their own port, so one you already have
 * open is not touched, and they use an empty browser profile, never your data.
 */
export default defineConfig({
    testDir: 'e2e',
    fullyParallel: true,
    workers: 5,
    timeout: 60_000,
    forbidOnly: true,
    reporter: 'list',
    // The pictures of e2e/visual.spec.ts: a difference above 0.1% of a picture is shown
    snapshotPathTemplate: 'e2e/pictures/{arg}{ext}',
    expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001, threshold: 0.05, animations: 'disabled', caret: 'hide', scale: 'css' } },
    use: {
        baseURL: APP_URL,
        browserName: 'chromium',
        viewport: { width: 375, height: 812 },
        timezoneId: 'America/Chicago',
        locale: 'en-US',
        serviceWorkers: 'block',
        actionTimeout: 10_000,
        trace: 'retain-on-failure',
    },
    webServer: {
        command: `npm run dev -- --port ${new URL(APP_URL).port} --strictPort`,
        url: APP_URL,
        timeout: 60_000,
        reuseExistingServer: false,
    },
});
