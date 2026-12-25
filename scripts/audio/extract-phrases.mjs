/**
 * Writes the list of everything that is recorded, from the app's own prayers:
 * scripts/audio/phrases.en.json and phrases.es.json.
 *
 *   node scripts/audio/extract-phrases.mjs
 *
 * Run it again after a prayer text was changed. A test fails until that is done.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// The prayers read one setting. Here there is no browser.
globalThis.localStorage = { getItem: () => null };

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({
    root, configFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true },
});
try {
    const { allClips } = await vite.ssrLoadModule('/src/audio/clips.ts');
    for (const language of ['en', 'es']) {
        const phrases = allClips(language).map(({ voice, text, isLitany }) => {
            const role = voice === 'female' ? 'leader' : 'response';
            const id = createHash('sha256').update(`${language}|${role}|${text}`).digest('hex').slice(0, 12);
            return { id, role, text, ...(isLitany && { litany: true }) };
        });
        if (new Set(phrases.map(({ id }) => id)).size !== phrases.length) throw new Error(`Two phrases have the same id (${language})`);
        writeFileSync(new URL(`phrases.${language}.json`, import.meta.url), `${JSON.stringify(phrases, null, 1)}\n`);
        const letters = phrases.reduce((sum, { text }) => sum + text.length, 0);
        const responses = phrases.filter(({ role }) => role === 'response').length;
        console.log(`${language}: ${phrases.length} unique phrases (${phrases.length - responses} leader, ${responses} response), ${letters} letters, the longest has ${Math.max(...phrases.map(({ text }) => text.length))}`);
    }
} finally {
    await vite.close();
}
