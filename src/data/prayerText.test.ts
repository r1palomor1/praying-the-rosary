import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { litanyRows, openRosaryScript } from '../engine/rosaryScript';
import type { Announcement, Language, MysterySetType } from '../types';
import { PrayerFlowEngine, type PrayerStep } from '../utils/prayerFlowEngine';
import { mysterySets } from './mysteries';
import { prayers } from './prayers';

const LANGUAGES = ['en', 'es'] as const;
const MYSTERIES = ['joyful', 'luminous', 'sorrowful', 'glorious'] as const;
const BACKUP = 'docs/backup/rosary-text-before-phase-2.2';

/** One step of the Rosary as it was before Phase 2.2. */
interface OldStep {
    step: number;
    type: string;
    title: string;
    text: string;
    spoken: [voice: string, text: string][];
    litany?: [call: string, response: string][];
    announcement?: { mystery: string; reflection: string; fruit: string; scripture: { reference: string; text: string } };
}
const backup = JSON.parse(readFileSync(`${BACKUP}/rosary-text.json`, 'utf8')) as { rosaries: Record<string, { name: string; blessing: string; steps: OldStep[] }> };

const stepsOf = (mysteryType: MysterySetType, language: Language): PrayerStep[] => {
    const engine = new PrayerFlowEngine(mysteryType, language);
    return Array.from({ length: engine.getTotalSteps() }, (_, index) => {
        engine.jumpToStep(index);
        return engine.getCurrentStep();
    });
};

describe.each(LANGUAGES)('the Prayers tab (%s)', (language) => {
    const steps = stepsOf('joyful', language);
    const guided = (type: PrayerStep['type']) => steps.find((step) => step.type === type)!;

    it('shows the same text as the guided Rosary', () => {
        const tab = {
            sign_of_cross_end: [prayers.opening.signOfTheCross, prayers.closing.signOfTheCross],
            apostles_creed: [prayers.opening.apostlesCreed],
            decade_our_father: [prayers.sequence.ourFather],
            decade_hail_mary: [prayers.sequence.hailMary],
            decade_glory_be: [prayers.sequence.gloryBe],
            fatima_prayer: [prayers.sequence.oMyJesus],
            hail_holy_queen: [prayers.closing.hailHolyQueen],
            final_collect: [prayers.closing.finalPrayer],
        } as const;
        for (const [type, shown] of Object.entries(tab)) {
            for (const prayer of shown) expect(prayer.text[language], type).toBe(guided(type as PrayerStep['type']).text);
        }
        const compared = Object.values(tab).flat().length + 1;
        expect(Object.values(prayers).flatMap((section) => Object.values(section)), 'every prayer of the tab is compared').toHaveLength(compared);
    });

    it('has the same litany, word for word', () => {
        const said = litanyRows(guided('litany_of_loreto')).flatMap(({ call, response }) => [call, response]).join(' ');
        expect(prayers.closing.litany.text[language].split(/\s+/).join(' ')).toBe(said);
        expect(prayers.closing.litany.text[language].split('\n\n')).toHaveLength(5);
    });

    it('has the same names of the mysteries', () => {
        for (const type of MYSTERIES) {
            const named = stepsOf(type, language).filter((step) => step.type === 'decade_announcement').map((step) => step.title!.split(': ')[1]);
            expect(mysterySets.find((set) => set.type === type)!.mysteries.map(({ title }) => title[language])).toEqual(named);
        }
    });
});

/** The list on the Vatican's pages, with the capitals and the American spelling of this app. */
const INVOCATIONS = {
    en: `Holy Mary|Holy Mother of God|Holy Virgin of virgins|Mother of Christ|Mother of the Church|Mother of Mercy|Mother of divine grace|Mother of Hope|Mother most pure|Mother most chaste|Mother inviolate|Mother undefiled|Mother most amiable|Mother most admirable|Mother of good counsel|Mother of our Creator|Mother of our Savior|Virgin most prudent|Virgin most venerable|Virgin most renowned|Virgin most powerful|Virgin most merciful|Virgin most faithful|Mirror of justice|Seat of wisdom|Cause of our joy|Spiritual vessel|Vessel of honor|Singular vessel of devotion|Mystical rose|Tower of David|Tower of ivory|House of gold|Ark of the covenant|Gate of heaven|Morning star|Health of the sick|Refuge of sinners|Solace of Migrants|Comfort of the afflicted|Help of Christians|Queen of Angels|Queen of Patriarchs|Queen of Prophets|Queen of Apostles|Queen of Martyrs|Queen of Confessors|Queen of Virgins|Queen of all Saints|Queen conceived without original sin|Queen assumed into heaven|Queen of the most holy Rosary|Queen of families|Queen of peace`,
    es: `Santa María|Santa Madre de Dios|Santa Virgen de las Vírgenes|Madre de Cristo|Madre de la Iglesia|Madre de la misericordia|Madre de la divina gracia|Madre de la esperanza|Madre purísima|Madre castísima|Madre siempre virgen|Madre inmaculada|Madre amable|Madre admirable|Madre del buen consejo|Madre del Creador|Madre del Salvador|Virgen prudentísima|Virgen digna de veneración|Virgen digna de alabanza|Virgen poderosa|Virgen clemente|Virgen fiel|Espejo de justicia|Trono de la sabiduría|Causa de nuestra alegría|Vaso espiritual|Vaso digno de honor|Vaso de insigne devoción|Rosa mística|Torre de David|Torre de marfil|Casa de oro|Arca de la Alianza|Puerta del cielo|Estrella de la mañana|Salud de los enfermos|Refugio de los pecadores|Consuelo de los migrantes|Consoladora de los afligidos|Auxilio de los cristianos|Reina de los Ángeles|Reina de los Patriarcas|Reina de los Profetas|Reina de los Apóstoles|Reina de los Mártires|Reina de los Confesores|Reina de las Vírgenes|Reina de todos los Santos|Reina concebida sin pecado original|Reina asunta a los Cielos|Reina del Santísimo Rosario|Reina de la familia|Reina de la paz`,
};

it.each(LANGUAGES)('%s: the Litany has the invocations of the Vatican, in its order', (language) => {
    const litany = stepsOf('joyful', language).find((step) => step.type === 'litany_of_loreto')!.litanyData;
    const calls = (litany.mary_invocations as { call: string }[]).map(({ call }) => call.replace(/,$/, '').toLowerCase());
    expect(calls).toEqual(INVOCATIONS[language].toLowerCase().split('|'));
    expect(calls).toHaveLength(54);
});

/** Every wording that Phase 2.2 changed in the guided Rosary, besides the Litany and the announcements. */
const NEW_WORDS: Record<Language, [before: string, after: string][]> = {
    en: [],
    es: [
        ['del Padre, del Hijo y del Espíritu Santo.', 'del Padre, y del Hijo, y del Espíritu Santo.'],
        ['a juzgar a los vivos y a los muertos', 'a juzgar a vivos y muertos'],
        ['A ti clamamos', 'A ti llamamos'],
        ['¡Oh, clemente,', '¡Oh, clementísima,'],
        ['Santisima', 'Santísima'],
    ],
};
const renewed = (text: string, language: Language) => NEW_WORDS[language].reduce((words, [before, after]) => words.replaceAll(before, after), text);

describe('the Rosary as it was before Phase 2.2', () => {
    it('is kept in a backup that nobody has changed', () => {
        const sums = readFileSync(`${BACKUP}/original-files/SHA256SUMS`, 'utf8').trim().split('\n').map((line) => line.trim().split(/\s+/));
        expect(sums).toHaveLength(11);
        // Git may give the files other line ends
        const withLineEnds = (text: string, end: string) => createHash('sha256').update(text.replace(/\r?\n/g, end)).digest('hex');
        for (const [sum, file] of sums) {
            const text = readFileSync(`${BACKUP}/original-files/${file}`, 'utf8');
            expect([withLineEnds(text, '\n'), withLineEnds(text, '\r\n')], file).toContain(sum);
        }
    });

    it.each(LANGUAGES.flatMap((language) => MYSTERIES.map((type) => [language, type] as const)))('%s, %s: the same 92 prayers, and no word is different that was not meant to be', (language, type) => {
        const old = backup.rosaries[`${language}.${type}`];
        const steps = stepsOf(type, language);
        const script = openRosaryScript(type, language);
        expect(steps).toHaveLength(92);
        expect(script.blessing).toBe(old.blessing);

        for (const before of old.steps) {
            const now = steps[before.step];
            const phrases = script.phrases(before.step);
            // The same step is the same prayer, so saved progress opens where it was left
            expect(now.type, `step ${before.step}`).toBe(before.type);
            if (before.announcement) {
                expect(phrases[0].text).toBe(now.title);
                expect(phrases[phrases.length - 1].text.split(': ')[1]).toBe(before.announcement.fruit);
                continue;
            }
            expect(now.title).toBe(before.title);
            if (before.litany) continue;
            expect(now.text).toBe(renewed(before.text, language));
            expect(phrases.map(({ voice, text }) => [voice, text])).toEqual(before.spoken.map(([voice, text]) => [voice, renewed(text, language)]));
        }
    });
});

describe('the announcement of a mystery', () => {
    const PARTS: Record<Announcement, string[]> = {
        short: ['title', 'fruit'],
        standard: ['title', 'reference', 'scripture', 'fruit'],
        full: ['title', 'reference', 'scripture', 'heading', 'reflection', 'fruit'],
    };

    it.each(LANGUAGES)('%s: says each part once, in the length that was chosen', (language) => {
        for (const type of MYSTERIES) {
            const set = mysterySets.find((mysteries) => mysteries.type === type)!;
            stepsOf(type, language).forEach((step, index) => {
                if (step.type !== 'decade_announcement') return;
                const mystery = set.mysteries[step.decadeNumber! - 1];
                for (const length of ['short', 'standard', 'full'] as const) {
                    const phrases = openRosaryScript(type, language, length).phrases(index);
                    expect(phrases.map(({ part }) => part)).toEqual(PARTS[length]);
                    expect(new Set(phrases.map(({ text }) => text)).size, 'nothing is said twice').toBe(phrases.length);
                }
                const full = openRosaryScript(type, language, 'full').phrases(index);
                const said = Object.fromEntries(full.map((phrase) => [phrase.part, phrase]));
                expect(said.scripture.text).toBe(mystery.scripture[language].text);
                expect(said.reflection.text).toBe(mystery.reflection[language]);
                expect(said.reflection.text).not.toBe(said.scripture.text);
                expect(said.reference.text).toBe(mystery.scripture[language].reference);
                expect(said.reference.say).toMatch(language === 'en' ? /^[A-Z][a-z]+, chapter \d+\.$/ : /^[A-Z][a-z]+, capítulo \d+\.$/);
            });
        }
    });
});
