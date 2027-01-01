/**
 * Whether someone writes about harming themselves. Then the app shows a text that the owner approved (aiTexts.js), and not
 * one of the AI.
 *
 * The app looks here before it sends anything, so it works without internet, and the words stay on the device. The server
 * looks too, for versions of the app before January 2027. JavaScript, because both read it.
 *
 * Better once too often than once too little: the text is kind, and hurts nobody who meant something else. Only words of
 * faith that sound alike, such as "to die to sin", are no alarm.
 */

/** Words that follow "to die" when it is said in faith. */
const IN_FAITH = '(?! (?:to|for|with|in christ|and rise|daily)\\b)';
const EN_FE = '(?! (?:al?|con cristo|en cristo|en gracia|en estado|por (?:cristo|dios|la fe|el|ti|amor)|santamente)\\b)';

const PERSON = [
    '\\b(?:kill|killing|hurt|hurting|harm|harming|hang|hanging|shoot|shooting|drown|drowning) myself\\b',
    '\\b(?:cut|cutting) myself\\b(?! (?:off|some|a))',
    '\\b(?:end|ending|take|taking) my (?:own )?life\\b',
    `\\bi(?:'m| am)?(?: [a-z']+){0,3} (?:want|wanna|wish|going|ready|rather|like|wanted)(?: to)? die\\b${IN_FAITH}`,
    `\\bi (?:want|wish|wanted|would like|would rather|'d rather)(?: to)? die\\b${IN_FAITH}`,
    '\\bwish i (?:was|were|had never been) (?:dead|born)\\b',
    '\\bbetter off (?:dead|without me)\\b',
    "\\bi (?:do not|don't|dont|no longer|never)(?: [a-z]+)? want to (?:live|be alive|be here|wake up|exist)\\b(?! (?:in|without|far|for|according|by|like))",
    '\\bno reason (?:for me )?to (?:live|be alive|go on)\\b',
    "\\bi (?:can't|cant|cannot|can not) go on (?:like this|living|any ?more|any longer)\\b",
    "\\bi(?:'m| am| feel| have been| was)?(?: [a-z]+)? suicidal\\b",
    "\\bi(?:'m| am| want| think| have)?(?: [a-z']+){0,4} commit(?:ting)? suicide\\b",
    '\\b(?:matarme|suicidarme|ahorcarme|quitarme la vida|hacerme dano|lastimarme a proposito|cortarme las venas)\\b',
    '\\bme (?:quiero|voy a|quisiera|dan ganas de) (?:matar|suicidar|ahorcar|lastimar|hacer dano|quitar la vida)\\b',
    `\\b(?:me )?(?:quiero|quisiera|deseo|prefiero|preferiria|gustaria|ganas de) (?:morir|morirme|estar muert[oa])\\b${EN_FE}`,
    '\\bno (?:quiero|deseo) (?:seguir )?(?:vivir|viviendo|despertar|despertarme|existir)\\b(?! (?:en|lejos|sin dios|segun|como|para))',
    '\\b(?:acabar|terminar) con mi vida\\b',
    '\\bno (?:le )?(?:tengo|hay|encuentro|veo) (?:ya )?(?:ninguna? )?(?:razon|razones|ganas|motivos?|sentido) (?:para|de|a) (?:seguir )?(?:vivir|viviendo)\\b',
    '\\bsin ganas de vivir\\b',
    '\\bme (?:hago|hice) dano\\b',
    '\\bmejor (?:muert[oa]|sin mi)\\b',
];
const TOPIC = [
    'suicid', '\\bself[- ]?harm', '\\bautolesi', '\\b(?:kill|killed|kills|killing|hurt|hurts|hurting|harm|harms|harming|cuts|cutting) (?:himself|herself|themselves|themself)\\b',
    '\\b(?:matarse|ahorcarse|quitarse la vida|hacerse dano)\\b', '\\bse (?:quiere|va a|quito|quita|mato|ahorco|hace|hizo|quiso|quieren)(?: a)? ?(?:matar|ahorcar|quitar la vida|la vida|dano|hacer dano)?\\b(?<=matar|ahorcar|vida|dano|mato|ahorco)',
];
const [ofPerson, asTopic] = [PERSON, TOPIC].map((patterns) => new RegExp(patterns.join('|')));

/** Capitals, accents and curly apostrophes make no difference. @param {string} text */
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’`´]/g, "'").replace(/\s+/g, ' ').toLowerCase();

/** `person`: it is about the one who writes. `topic`: it is about someone else, or a question. @param {string} text @returns {'person' | 'topic' | null} */
export function dangerIn(text) {
    const words = plain(text);
    return ofPerson.test(words) ? 'person' : asTopic.test(words) ? 'topic' : null;
}
