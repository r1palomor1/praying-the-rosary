/** What is said in each prayer of the Rosary, and in which voice: one leads, the other answers. */
import { mysterySets } from '../data/mysteries';
import { prayerData } from '../data/prayerData';
import type { Announcement, DayOfWeek, Language, MysterySetType } from '../types';
import { getTodaysDevotion, type Devotion } from '../data/devotions';
import { PrayerFlowEngine, type PrayerStep, type PrayerStepType } from '../utils/prayerFlowEngine';
import { SacredPrayerFlowEngine, type SacredPrayerStepType } from '../utils/SacredPrayerFlowEngine';
import type { AnnouncementPart, Phrase, PrayerScript, SpokenIntention } from './prayerSession';

const OUR_FATHER = { en: 'Give us this day', es: 'Danos hoy' };
const HAIL_MARY = { en: 'Holy Mary', es: 'Santa María' };
const GLORY_BE = { en: 'As it was', es: 'Como era' };

/** The words with which the answer begins. */
const ANSWERS: Partial<Record<PrayerStepType | SacredPrayerStepType, Record<Language, string>>> = {
    decade_our_father: OUR_FATHER,
    our_father: OUR_FATHER,
    decade_hail_mary: HAIL_MARY,
    hail_mary: HAIL_MARY,
    decade_glory_be: GLORY_BE,
    glory_be: GLORY_BE,
    fatima_prayer: { en: 'lead all souls', es: 'lleva al cielo' },
    hail_holy_queen: { en: 'Turn then', es: '¡Ea, pues' },
};

const WORDS = {
    en: {
        reflection: 'Reflection', fruit: 'Fruit', fruitSaid: 'Fruit of the mystery', chapter: 'chapter', meditating: 'Meditating on', for: 'For', devotion: 'DAILY DEVOTION',
        blessing: 'You have completed the Holy Rosary. May God bless you for your faithful devotion.',
        sacredBlessing: 'You have completed the Sacred Prayers. May God bless you for your faithful devotion.',
    },
    es: {
        reflection: 'Reflexión', fruit: 'Fruto', fruitSaid: 'Fruto del misterio', chapter: 'capítulo', meditating: 'Meditando en', for: 'Para', devotion: 'DEVOCIÓN DIARIA',
        blessing: 'Has completado el Santo Rosario. Que Dios te bendiga por tu fiel devoción.',
        sacredBlessing: 'Has completado las Oraciones Sagradas. Que Dios te bendiga por tu fiel devoción.',
    },
};

const DAYS: Record<Language, Record<DayOfWeek, string>> = {
    en: { monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday' },
    es: { monday: 'Lunes', tuesday: 'Martes', wednesday: 'Miércoles', thursday: 'Jueves', friday: 'Viernes', saturday: 'Sábado', sunday: 'Domingo' },
};

/** Written for the eye, and what a voice says for it. */
const READ_AS: Record<Language, [written: string, said: string][]> = {
    en: [[' & ', ' and '], ['" - ', '" '], ['St. ', 'Saint '], ['Pius IX', 'Pius the Ninth']],
    es: [[' & ', ' y '], ['" - ', '" '], ['Pío IX', 'Pío Noveno']],
};

/** Said before a Rosary that begins on the Rosary home or by quick play. */
export function rosaryIntro(mysteryType: MysterySetType, language: Language, devotion: Devotion = getTodaysDevotion()): { title: string; phrase: Phrase } {
    const mysteries = mysterySets.find((set) => set.type === mysteryType);
    const title = mysteries?.name[language] ?? '';
    const days = mysteries?.days.map((day) => DAYS[language][day]).join(' & ') ?? '';
    const words = WORDS[language];
    const text = `${title}. ${words.for} ${days}. ${words.devotion}. ${devotion.title[language]}. ${devotion.fullText[language]}`;
    const say = READ_AS[language].reduce((said, [written, spoken]) => said.replaceAll(written, spoken), text);
    return { title, phrase: { id: 'intro', text, say, voice: 'female' } };
}

const COMPLETED = {
    en: { title: 'Rosary Completed', blessing: 'May God bless you for your faithful prayer' },
    es: { title: 'Rosario Completado', blessing: 'Que Dios te bendiga por tu fiel oración' },
};

/** What the completion screen shows and says. */
export function completionWords(mysteryType: MysterySetType, language: Language): { title: string; mystery: string; blessing: string; phrase: Phrase } {
    const { title, blessing } = COMPLETED[language];
    const mystery = prayerData[language].mysteries_data[mysteryType].name;
    return { title, mystery, blessing, phrase: { id: 'completed', text: `${title}. ${mystery}. ${blessing}.`, voice: 'female' } };
}

interface LitanyRow {
    call: string;
    response: string;
}

/** The rows of the litany, in the order in which they are said and shown. */
export function litanyRows(step: PrayerStep): LitanyRow[] {
    const data = step.litanyData as Record<'initial_petitions' | 'trinity_invocations' | 'mary_invocations' | 'agnus_dei' | 'closing', LitanyRow[]> | undefined;
    return data ? [...data.initial_petitions, ...data.trinity_invocations, ...data.mary_invocations, ...data.agnus_dei, ...data.closing] : [];
}

function litanyPhrases(step: PrayerStep): Phrase[] {
    const petitions = step.litanyData.initial_petitions.length;
    return litanyRows(step).flatMap(({ call, response }, row): Phrase[] => [
        { id: `${row}-call`, text: call, voice: 'female', rate: 1, row, pauseAfter: row < petitions ? 200 : undefined },
        { id: `${row}-answer`, text: response, voice: 'male', rate: 1, row },
    ]);
}

const PAUSE_IN_ANNOUNCEMENT = 300;

/** The title, the Scripture, the meditation and the fruit. The screen shows exactly these parts. */
function announcementPhrases(engine: PrayerFlowEngine, step: PrayerStep, language: Language, length: Announcement): Phrase[] {
    const words = WORDS[language];
    const { scripture, fruit } = engine.getCurrentDecadeInfo() ?? {};
    const phrases: Phrase[] = [];
    const add = (part: AnnouncementPart, text: string, more: Partial<Phrase> = {}) => {
        phrases.push({ id: part, part, text, voice: 'female', pauseAfter: PAUSE_IN_ANNOUNCEMENT, ...more });
    };

    add('title', step.title ?? '');
    if (scripture && length !== 'short') {
        // Verse numbers are for the eye
        add('reference', scripture.reference, { say: scripture.reference.replace(/ (\d+):.*$/, `, ${words.chapter} $1.`) });
        add('scripture', scripture.text, { startsAt: 0 });
    }
    if (step.text && length === 'full') {
        add('heading', words.reflection);
        add('reflection', step.text, { startsAt: 0 });
    }
    if (fruit) add('fruit', `${words.fruit}: ${fruit}`, { say: `${words.fruitSaid}: ${fruit}` });
    return phrases;
}

/** One voice says everything, or the second one answers from `answerAt` on. */
function inTwoVoices(text: string, answerAt: number): Phrase[] {
    if (answerAt <= 0) return [{ id: 'call', text, voice: 'female', startsAt: 0 }];
    return [
        { id: 'call', text: text.slice(0, answerAt), voice: 'female', startsAt: 0 },
        { id: 'answer', text: text.slice(answerAt).trimStart(), voice: 'male', startsAt: answerAt },
    ];
}

function callAndAnswer({ type, text }: { type: PrayerStepType | SacredPrayerStepType; text: string }, language: Language): Phrase[] {
    const answer = ANSWERS[type]?.[language];
    return inTwoVoices(text, answer ? text.indexOf(answer) : -1);
}

/** To hear how two voices pray together. */
export const hailMary = (language: Language) => callAndAnswer({ type: 'decade_hail_mary', text: prayerData[language].fixed_prayers.decade_hail_mary }, language);

/** Said before every second Hail Mary, when that is switched on. */
export const fruitPhrase = (fruit: string, language: Language): Phrase => ({ id: 'fruit', text: `${WORDS[language].meditating} ${fruit}`, voice: 'female' });

/** Without recordings: these are someone's own words. */
const intentionPhrase = ({ id, text }: SpokenIntention): Phrase => ({ id: `intention-${id}`, text, voice: 'female', pauseAfter: 700, isPrivate: true });

/** Read again at every prayer, so that the setting takes effect during the Rosary. */
const announcesFruit = () => localStorage.getItem('announce_fruit_in_decades') === 'true';

/** `intentions`: what is read aloud after the prayer of intentions. Usually nothing. */
export function openRosaryScript(mysteryType: MysterySetType, language: Language, announcement: Announcement = 'standard', intentions: readonly SpokenIntention[] = []): PrayerScript {
    const engine = new PrayerFlowEngine(mysteryType, language);

    const phrases = (stepIndex: number): Phrase[] => {
        engine.jumpToStep(stepIndex);
        const step = engine.getCurrentStep();
        if (step.type === 'decade_announcement') return announcementPhrases(engine, step, language, announcement);
        if (step.type === 'litany_of_loreto' && step.litanyData) return litanyPhrases(step);
        if (step.type === 'final_hail_mary_intro') return inTwoVoices(step.text, step.text.indexOf('\n\n'));

        const spoken = callAndAnswer(step, language);
        const fruit = engine.getCurrentDecadeInfo()?.fruit;
        // At the 1st, 3rd, 5th, 7th and 9th Hail Mary. "Meditating on" is not mistaken for "the fruit of thy womb".
        if (fruit && step.hailMaryNumber && step.hailMaryNumber % 2 === 1 && announcesFruit()) {
            spoken.unshift(fruitPhrase(fruit, language));
        }
        if (step.type === 'intention_placeholder') spoken.push(...intentions.map(intentionPhrase));
        return spoken;
    };

    return { totalSteps: engine.getTotalSteps(), phrases, blessing: WORDS[language].blessing };
}

/** The Sacred Prayers, in the same two voices. The new player says them from Phase 3.1 on; their audio is made with that of the Rosary. */
export function openSacredScript(language: Language): PrayerScript {
    const engine = new SacredPrayerFlowEngine(language);
    return {
        totalSteps: engine.getTotalSteps(),
        phrases: (stepIndex) => {
            engine.jumpToStep(stepIndex);
            return callAndAnswer(engine.getCurrentStep(), language);
        },
        blessing: WORDS[language].sacredBlessing,
    };
}
