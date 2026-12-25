/** What is said in each prayer of the Rosary, and in which voice: one leads, the other answers. */
import { mysterySets } from '../data/mysteries';
import type { DayOfWeek, Language, MysterySetType } from '../types';
import { getTodaysDevotion } from '../data/devotions';
import { PrayerFlowEngine, type PrayerStep, type PrayerStepType } from '../utils/prayerFlowEngine';
import type { Phrase, PrayerScript } from './prayerSession';

/** The words with which the answer begins. */
const ANSWERS: Partial<Record<PrayerStepType, Record<Language, string>>> = {
    decade_our_father: { en: 'Give us this day', es: 'Danos hoy' },
    decade_hail_mary: { en: 'Holy Mary', es: 'Santa María' },
    decade_glory_be: { en: 'As it was', es: 'Como era' },
    fatima_prayer: { en: 'lead all souls', es: 'lleva al cielo' },
    hail_holy_queen: { en: 'Turn then', es: '¡Ea, pues' },
};

const WORDS = {
    en: {
        reflection: 'Reflection', fruit: 'Fruit of the mystery', scripture: 'Scripture', meditating: 'Meditating on', for: 'For', devotion: 'DAILY DEVOTION',
        blessing: 'You have completed the Holy Rosary. May God bless you for your faithful devotion.',
    },
    es: {
        reflection: 'Reflexión', fruit: 'Fruto del misterio', scripture: 'Lectura', meditating: 'Meditando en', for: 'Para', devotion: 'DEVOCIÓN DIARIA',
        blessing: 'Has completado el Santo Rosario. Que Dios te bendiga por tu fiel devoción.',
    },
};

const DAYS: Record<Language, Record<DayOfWeek, string>> = {
    en: { monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday' },
    es: { monday: 'Lunes', tuesday: 'Martes', wednesday: 'Miércoles', thursday: 'Jueves', friday: 'Viernes', saturday: 'Sábado', sunday: 'Domingo' },
};

/** Said before a Rosary that begins on the Rosary home or by quick play. */
export function rosaryIntro(mysteryType: MysterySetType, language: Language): { title: string; text: string } {
    const mysteries = mysterySets.find((set) => set.type === mysteryType);
    const title = mysteries?.name[language] ?? '';
    const days = mysteries?.days.map((day) => DAYS[language][day]).join(' & ') ?? '';
    const devotion = getTodaysDevotion();
    const words = WORDS[language];
    return { title, text: `${title}. ${words.for} ${days}. ${words.devotion}. ${devotion.title[language]}. ${devotion.fullText[language]}` };
}

interface LitanyRow {
    call: string;
    response: string;
}

/** The rows of the litany, in the order in which they are said and shown. */
export function litanyRows(step: PrayerStep): LitanyRow[] {
    const data = step.litanyData as Record<'initial_petitions' | 'trinity_invocations' | 'mary_invocations' | 'agnus_dei', LitanyRow[]> | undefined;
    return data ? [...data.initial_petitions, ...data.trinity_invocations, ...data.mary_invocations, ...data.agnus_dei] : [];
}

function litanyPhrases(step: PrayerStep): Phrase[] {
    const petitions = step.litanyData.initial_petitions.length;
    return litanyRows(step).flatMap(({ call, response }, row): Phrase[] => [
        { id: `${row}-call`, text: call, voice: 'female', rate: 1, row, pauseAfter: row < petitions ? 200 : undefined },
        { id: `${row}-answer`, text: response, voice: 'male', rate: 1, row },
    ]);
}

/** The title, the reflection, the fruit and the scripture, in one go. */
function announcement(engine: PrayerFlowEngine, step: PrayerStep, language: Language): string {
    const words = WORDS[language];
    const decade = engine.getCurrentDecadeInfo();
    let text = `${step.title}. ${words.reflection}. ${step.text}`;
    if (decade?.fruit) text += `. ${words.fruit}: ${decade.fruit}`;
    if (decade?.scripture) text += `. ${words.scripture}: ${decade.scripture.text}`;
    return text;
}

/** One voice says everything, or the second one answers from `answerAt` on. */
function inTwoVoices(text: string, answerAt: number): Phrase[] {
    if (answerAt <= 0) return [{ id: 'call', text, voice: 'female', startsAt: 0 }];
    return [
        { id: 'call', text: text.slice(0, answerAt), voice: 'female', startsAt: 0 },
        { id: 'answer', text: text.slice(answerAt).trimStart(), voice: 'male', startsAt: answerAt },
    ];
}

/** Read again at every prayer, so that the setting takes effect during the Rosary. */
const announcesFruit = () => localStorage.getItem('announce_fruit_in_decades') === 'true';

export function openRosaryScript(mysteryType: MysterySetType, language: Language): PrayerScript {
    const engine = new PrayerFlowEngine(mysteryType, language);

    const phrases = (stepIndex: number): Phrase[] => {
        engine.jumpToStep(stepIndex);
        const step = engine.getCurrentStep();
        if (step.type === 'decade_announcement') return [{ id: 'call', text: announcement(engine, step, language), voice: 'female', startsAt: 0 }];
        if (step.type === 'litany_of_loreto' && step.litanyData) return litanyPhrases(step);
        if (step.type === 'final_hail_mary_intro') return inTwoVoices(step.text, step.text.indexOf('\n\n'));

        const answer = ANSWERS[step.type]?.[language];
        const spoken = inTwoVoices(step.text, answer ? step.text.indexOf(answer) : -1);
        const fruit = engine.getCurrentDecadeInfo()?.fruit;
        // At the 1st, 3rd, 5th, 7th and 9th Hail Mary. "Meditating on" is not mistaken for "the fruit of thy womb".
        if (fruit && step.hailMaryNumber && step.hailMaryNumber % 2 === 1 && announcesFruit()) {
            spoken.unshift({ id: 'fruit', text: `${WORDS[language].meditating} ${fruit}`, voice: 'female' });
        }
        return spoken;
    };

    return { totalSteps: engine.getTotalSteps(), phrases, blessing: WORDS[language].blessing };
}
