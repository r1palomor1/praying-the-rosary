/** The signs of some sentences, for voices.py: node scripts/voices/sentences.mjs <language> <what is known about the voice, as JSON> */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The app is put together by Vite, which does not need the endings of the files
registerHooks({ resolve: (name, context, next) => next(/^\.\.?\/.*\/\w+$|^\.\/\w+$/.test(name) ? `${name}.ts` : name, context) });
const { signsOf, soundsOf } = await import('../../src/voices/sounds.ts');
const { createEnglishWords } = await import('../../src/voices/englishWords.ts');

const [language, facts] = process.argv.slice(2);
const voice = JSON.parse(facts);
const read = (path) => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8'));
const words = language === 'en' ? createEnglishWords(read('voices/v1/english.json')) : null;
const psalm = read(`bible/v1/${language}/PSA.json`).chapters.find(({ n }) => n === 23);
const sentences = psalm.paragraphs.flatMap(({ verses }) => verses.map(({ t }) => t.replace(/\s+/g, ' ')));
process.stdout.write(JSON.stringify(sentences.filter((text) => text.length > 30).map((text) => signsOf(soundsOf(text, language, words, voice), voice))));
