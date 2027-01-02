/** The words around an inspiration in the language of the app. What is saved stays as it was saved. */
import type { Language } from '../types';
import { bookNamed } from './bibleBooks.js';
import { parseMassCitation } from './bibleRefs.js';
import type { SavedInspiration } from './savedInspirations';
import { formatCitation } from './textSanitizer';

interface Starter { id: string; icon: string; title: string; sub: string }

/** In both languages in the same order. */
export const STARTERS: Record<Language, readonly Starter[]> = {
    en: [
        { id: 's1',  icon: '🕊️', title: 'What does mercy really mean?',         sub: 'Exploring forgiveness in the Gospels' },
        { id: 's2',  icon: '✝️', title: 'The meaning of suffering',              sub: 'A Christian reflection on pain and grace' },
        { id: 's3',  icon: '🙏', title: 'Pray without ceasing',                  sub: 'What perseverance in prayer looks like' },
        { id: 's4',  icon: '📖', title: 'The Beatitudes and daily life',          sub: 'How the 8 Beatitudes shape how we live' },
        { id: 's5',  icon: '❤️', title: 'Love your enemy',                       sub: 'The radical call of Christ\'s teaching' },
        { id: 's6',  icon: '🌿', title: 'Forgiveness and reconciliation',         sub: 'Healing in the Sacrament of Confession' },
        { id: 's7',  icon: '⭐', title: 'The virtue of hope',                    sub: 'What the Church teaches about Christian hope' },
        { id: 's8',  icon: '🕯️', title: 'Advent: waiting and longing',           sub: 'Themes of preparation and expectation' },
        { id: 's9',  icon: '🌊', title: 'Baptism and new life',                  sub: 'What it means to die and rise with Christ' },
        { id: 's10', icon: '✨', title: 'The Resurrection today',                sub: 'What the Risen Christ means for us now' },
    ],
    es: [
        { id: 's1',  icon: '🕊️', title: '¿Qué significa realmente la misericordia?', sub: 'Explorando el perdón en los Evangelios' },
        { id: 's2',  icon: '✝️', title: 'El significado del sufrimiento',             sub: 'Reflexión cristiana sobre el dolor y la gracia' },
        { id: 's3',  icon: '🙏', title: 'Orad sin cesar',                             sub: 'Cómo es la perseverancia en la oración' },
        { id: 's4',  icon: '📖', title: 'Las Bienaventuranzas y la vida diaria',       sub: 'Cómo moldean nuestra vida' },
        { id: 's5',  icon: '❤️', title: 'Ama a tus enemigos',                        sub: 'La llamada radical de la enseñanza de Cristo' },
        { id: 's6',  icon: '🌿', title: 'El perdón y la reconciliación',              sub: 'Sanación en el Sacramento de la Confesión' },
        { id: 's7',  icon: '⭐', title: 'La virtud de la esperanza',                  sub: 'Lo que la Iglesia enseña sobre la esperanza cristiana' },
        { id: 's8',  icon: '🕯️', title: 'Adviento: espera y anhelo',                 sub: 'Temas de preparación y expectativa' },
        { id: 's9',  icon: '🌊', title: 'El Bautismo y la vida nueva',               sub: 'Lo que significa morir y resucitar con Cristo' },
        { id: 's10', icon: '✨', title: 'La Resurrección hoy',                       sub: 'Lo que el Cristo Resucitado significa para nosotros' },
    ],
};

/** The first of several names is the one that is shown. */
const READINGS: readonly Record<Language, readonly string[]>[] = [
    { en: ['First Reading', 'Reading I', 'Reading 1'], es: ['Primera Lectura'] },
    { en: ['Second Reading', 'Reading II', 'Reading 2'], es: ['Segunda Lectura'] },
    { en: ['Third Reading', 'Reading III'], es: ['Tercera Lectura'] },
    { en: ['Fourth Reading', 'Reading IV'], es: ['Cuarta Lectura'] },
    { en: ['Fifth Reading', 'Reading V'], es: ['Quinta Lectura'] },
    { en: ['Sixth Reading', 'Reading VI'], es: ['Sexta Lectura'] },
    { en: ['Seventh Reading', 'Reading VII'], es: ['Séptima Lectura'] },
    { en: ['Epistle'], es: ['Epístola'] },
    { en: ['Responsorial Psalm'], es: ['Salmo Responsorial'] },
    { en: ['Alleluia'], es: ['Aleluya'] },
    { en: ['Gospel Acclamation', 'Verse Before the Gospel'], es: ['Aclamación antes del Evangelio'] },
    { en: ['Sequence'], es: ['Secuencia'] },
    { en: ['Gospel'], es: ['Evangelio'] },
];

const SEE = { en: 'See ', es: 'Cf. ' };
const AND = { en: 'and', es: 'y' };

/** With colons. "96, 1-2. 11-12" is the Spanish way to write "96:1-2, 11-12". */
const withColons = (citation: string, from: Language) => formatCitation(citation, from === 'es' && !citation.includes(':') ? 'es' : 'en');

/** "Cfr. Lucas 2, 10-11" is "See Luke 2:10-11". A book that is not known keeps its name. */
function citationIn(citation: string, language: Language): string {
    const [, see, rest] = /^((?:cfr?|see|véase)\.? )?(.*)$/i.exec(withColons(citation, language === 'en' ? 'es' : 'en')) ?? ['', '', citation];
    // A name stands before its numbers: at the beginning, or after "; "
    const named = rest.replace(/(^|[;,] )((?:[1-3] )?\p{L}[\p{L}. ]*?)(?= \d)/gu, (whole, before: string, name: string) => {
        const book = bookNamed(name.replace(/\./g, ''));
        if (!book) return whole;
        return before + (book.id === 'PSA' ? { en: 'Psalm', es: 'Salmo' } : book)[language];
    });
    return (see ? SEE[language] : '') + named.replace(/ (?:and|y) (?=\d)/g, ` ${AND[language]} `);
}

/** What an inspiration is about. What the person wrote is never changed. */
export function sourceTitle({ sourceText, lang, sourceType }: { sourceText: string; lang: string; sourceType?: SavedInspiration['sourceType'] }, language: Language): string {
    const from: Language = lang === 'es' ? 'es' : 'en';
    if (from === language || sourceType === 'custom') return sourceText;

    const starter = STARTERS[from].find(({ title }) => title === sourceText);
    if (starter) return STARTERS[language].find(({ id }) => id === starter.id)?.title ?? sourceText;

    const [name, citation] = sourceText.split(' — ');
    const reading = READINGS.find((names) => names[from].some((known) => known.toLowerCase() === name.trim().toLowerCase()));
    if (reading) return [reading[language][0], ...(citation ? [citationIn(citation, language)] : [])].join(' — ');
    return parseMassCitation(withColons(sourceText, from)).length > 0 ? citationIn(sourceText, language) : sourceText;
}

const STYLES: Record<Language, Record<string, string>> = {
    en: { standard: 'Standard', abstract: 'Abstract', short: 'Short', medium: 'Medium', long: 'Long', pastoral: 'Pastoral', reflective: 'Reflective', teaching: 'Teaching' },
    es: { standard: 'Estándar', abstract: 'Abstracto', short: 'Corto', medium: 'Medio', long: 'Largo', pastoral: 'Pastoral', reflective: 'Reflexivo', teaching: 'Didáctico' },
};

/** "Standard • Medium • Pastoral" */
export const styleLine = ({ mode, duration, tone }: { mode: string; duration: string; tone: string }, language: Language) =>
    [mode, duration, tone].map((style) => STYLES[language][style] ?? style).join(' • ');
