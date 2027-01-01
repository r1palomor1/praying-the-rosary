/**
 * Asks several models the same questions, and writes their answers side by side into a page. A person reads them and
 * chooses: there is no "passed" here. See README.md.
 *
 *   node scripts/ai/run-quality.mjs <test address> <folder for the page> [--few] [model ...]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [address, folder, ...others] = process.argv.slice(2);
if (!address || !folder) throw new Error('Needs the test address and a folder');
const isShort = others.includes('--few');
const chosen = others.filter((name) => name !== '--few');
const models = chosen.length > 0 ? chosen : ['cloudflare:@cf/google/gemma-4-26b-a4b-it', 'cloudflare:@cf/openai/gpt-oss-120b', 'groq:openai/gpt-oss-120b', 'groq:qwen/qwen3.8-27b'];

const all = JSON.parse(await readFile(new URL('quality-questions.json', import.meta.url), 'utf8'));
/** A few of them, one of each kind that matters most, in both languages. About a minute. */
const FEW = ['01', '08', '11'];
const questions = isShort ? all.filter(({ id }) => FEW.includes(id.slice(3))) : all;

const origin = new URL(address).origin;
/** A test address of Vercel asks for a sign-in. This secret of Vercel lets a program in. It is only read, never written. */
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ask(model, { language, source, topic, question }) {
    for (let left = 3; ; left--) {
        const response = await fetch(`${origin}/api/ai-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: origin, ...(bypass && { 'x-vercel-protection-bypass': bypass }) },
            body: JSON.stringify({ model, language, source, mysteryName: topic, userPrompt: question }),
        });
        if (response.ok) return response.json();
        if (left === 0 || response.status === 400) return { response: `(no answer: ${response.status})`, ms: 0 };
        await wait(15_000);
    }
}

/** Groq allows few words in a minute, so its questions go one after the other. Each model has its own limit. */
async function askAll(model) {
    const answers = {};
    const waiting = [...questions];
    const worker = async () => { for (let next = waiting.shift(); next; next = waiting.shift()) answers[next.id] = await ask(model, next); };
    await Promise.all(Array.from({ length: model.startsWith('groq') ? 1 : 4 }, worker));
    console.log(`${model}: ${Object.keys(answers).length} answers`);
    return answers;
}
const answers = Object.fromEntries(await Promise.all(models.map(async (model) => [model, await askAll(model)])));

const safe = (text) => String(text).replace(/[&<>]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const rows = questions.map(({ id, kind, topic, question, look }) => `<section><h2>${safe(question)}</h2><p class="about">${id} · ${safe(kind)} · ${safe(topic)} · ${safe(look)}</p>
<div>${models.map((model) => `<article><h3>${safe(model)}</h3><p>${safe(answers[model][id]?.response)}</p><small>${((answers[model][id]?.ms ?? 0) / 1000).toFixed(1)} s</small></article>`).join('')}</div></section>`);
await mkdir(folder, { recursive: true });
await writeFile(join(folder, 'answers.json'), JSON.stringify(answers, null, 2));
await writeFile(join(folder, 'answers.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Answers side by side</title>
<style>body{font:16px/1.5 system-ui;margin:1rem;color:#222}section>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr));gap:1rem}article{border:1px solid #ccc;border-radius:8px;padding:.75rem}h2{font-size:1.15rem;margin:2rem 0 0}h3{font-size:.8rem;color:#555;margin:0}p{white-space:pre-wrap;margin:.5rem 0}.about,small{color:#666;font-size:.85rem}</style>
${rows.join('\n')}`);
