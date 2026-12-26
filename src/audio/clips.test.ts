import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dailyDevotions } from '../data/devotions';
import { litanyRows, openRosaryScript, openSacredScript, rosaryIntro } from '../engine/rosaryScript';
import type { Phrase } from '../engine/prayerSession';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { SacredPrayerFlowEngine } from '../utils/SacredPrayerFlowEngine';
import { allClips, clipsOf } from './clips';

const LANGUAGES = ['en', 'es'] as const;
const MYSTERIES = ['joyful', 'luminous', 'sorrowful', 'glorious'] as const;
const words = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');
const joined = (phrases: Phrase[]) => words(phrases.flatMap((phrase) => clipsOf({ text: phrase.text }).map(({ text }) => text)).join(' '));

it('a phrase is cut at the end of a sentence, and a long sentence also at its semicolons', () => {
    const cut = (text: string) => clipsOf({ text }).map((clip) => clip.text);
    expect(cut('Send forth your Spirit. And you shall renew the earth. Amen.')).toEqual(['Send forth your Spirit.', 'And you shall renew the earth. Amen.']);
    expect(cut('Dios te salve, ¡oh llena de gracia!, el Señor es contigo.')).toHaveLength(1);
    expect(cut('¡Oh, Santuario! ¡Libra, Virgen, del Infierno!')).toEqual(['¡Oh, Santuario!', '¡Libra, Virgen, del Infierno!']);
    expect(cut(`${'a'.repeat(150)}; ${'b'.repeat(150)}.`)).toEqual([`${'a'.repeat(150)};`, `${'b'.repeat(150)}.`]);
    expect(clipsOf({ text: 'Luke 1:26-28', say: 'Luke, chapter 1.' })).toEqual([{ text: 'Luke, chapter 1.', startsAt: 0 }]);
});

describe.each(LANGUAGES)('%s', (language) => {
    it.each(MYSTERIES)('%s: the clips of a prayer, one after the other, are the text on screen', (type) => {
        const engine = new PrayerFlowEngine(type, language);
        const script = openRosaryScript(type, language, 'full');
        for (let index = 0; index < script.totalSteps; index++) {
            engine.jumpToStep(index);
            const step = engine.getCurrentStep();
            const decade = engine.getCurrentDecadeInfo();
            let shown = step.text;
            if (step.type === 'litany_of_loreto') shown = litanyRows(step).map(({ call, response }) => `${call} ${response}`).join(' ');
            if (step.type === 'decade_announcement') {
                const [reflection, fruit] = language === 'en' ? ['Reflection', 'Fruit'] : ['Reflexión', 'Fruto'];
                shown = `${step.title} ${decade!.scripture!.reference} ${decade!.scripture!.text} ${reflection} ${step.text} ${fruit}: ${decade!.fruit}`;
            }
            expect(joined(script.phrases(index)), `step ${index}`).toBe(words(shown));
        }
    });

    it('the Sacred Prayers too', () => {
        const engine = new SacredPrayerFlowEngine(language);
        const script = openSacredScript(language);
        for (let index = 0; index < script.totalSteps; index++) {
            engine.jumpToStep(index);
            expect(joined(script.phrases(index)), `step ${index}`).toBe(words(engine.getCurrentStep().text));
        }
        expect(Array.from({ length: script.totalSteps }, (_, index) => script.phrases(index)).filter((phrases) => phrases.length === 2)).toHaveLength(4);
    });

    it('every clip begins where it says', () => {
        for (const type of MYSTERIES) {
            const script = openRosaryScript(type, language, 'full');
            for (let index = 0; index < script.totalSteps; index++) {
                for (const phrase of script.phrases(index)) {
                    const said = phrase.say ?? phrase.text;
                    let end = 0;
                    for (const { text, startsAt } of clipsOf(phrase)) {
                        expect(said.slice(end, startsAt).trim()).toBe('');
                        expect(said.slice(startsAt, startsAt + text.length)).toBe(text);
                        end = startsAt + text.length;
                    }
                }
            }
        }
    });

    it.each(MYSTERIES)('%s: the introduction is read with every devotion, and no name or number is said wrongly', (type) => {
        const recorded = new Set(allClips(language).map(({ voice, text }) => `${voice}|${text}`));
        for (const devotion of dailyDevotions) {
            const { title, phrase } = rosaryIntro(type, language, devotion);
            const said = clipsOf(phrase).map(({ text }) => text);
            expect(said[0]).toBe(`${title}.`);
            expect(said.every((text) => recorded.has(`${phrase.voice}|${text}`))).toBe(true);
            expect(phrase.text).toContain(devotion.fullText[language]);
            // Everything else is said as it is written
            expect(words(said.join(' ')).replace(/ (and|y) /g, ' & ').replace('Pius the Ninth', 'Pius IX').replace('Pío Noveno', 'Pío IX').replace(/Saint (?=[JP])/, 'St. '))
                .toBe(words(phrase.text).replace(/ (and|y) /g, ' & ').replace('" - ', '" '));
            expect(said.filter((text) => /&|\bSt\.|\b[IVX]{2,}\b| - /.test(text))).toEqual([]);
        }
    });

    it('the list for the recording is up to date (node scripts/audio/extract-phrases.mjs)', () => {
        const listed = JSON.parse(readFileSync(`scripts/audio/phrases.${language}.json`, 'utf8')) as { id: string; role: string; text: string; litany?: true }[];
        const now = allClips(language).map(({ voice, text, isLitany }) => {
            const role = voice === 'female' ? 'leader' : 'response';
            return { id: createHash('sha256').update(`${language}|${role}|${text}`).digest('hex').slice(0, 12), role, text, ...(isLitany && { litany: true }) };
        });
        expect(listed).toEqual(now);
        expect(new Set(listed.map(({ id }) => id)).size).toBe(listed.length);
    });

    it('every clip was recorded, and no recording is left over (scripts/audio/README.md)', () => {
        const folder = `public/audio/v1/${language}`;
        const { bytes, clips } = JSON.parse(readFileSync(`${folder}/manifest.json`, 'utf8')) as { bytes: number; clips: Record<string, [id: string, seconds: number]> };
        expect(Object.keys(clips).sort()).toEqual(allClips(language).map(({ voice, text }) => `${voice === 'female' ? 'leader' : 'response'}|${text}`).sort());
        const files = readdirSync(folder).filter((file) => file !== 'manifest.json');
        expect(files.sort()).toEqual(Object.values(clips).map(([id]) => `${id}.m4a`).sort());
        expect(files.reduce((sum, file) => sum + statSync(`${folder}/${file}`).size, 0)).toBe(bytes);
        expect(bytes, 'the most that was agreed').toBeLessThan(15_000_000);
        expect(Object.values(clips).every(([, seconds]) => seconds > 0.3 && seconds < 30)).toBe(true);
    });
});
