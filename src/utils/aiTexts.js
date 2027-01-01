/**
 * What the app itself says around the AI. The AI never writes these words: the owner approved each of them on
 * January 1, 2027, so none is changed without asking. JavaScript, because the server reads them too, for versions of the
 * app from before that day.
 */

/** @typedef {import('../types').Language} Language */
/** @typedef {'person' | 'topic'} Danger */

/** A blank line between paragraphs, and [words](address) for a number that can be tapped. */
const HELP = {
    /** For someone who thinks of harming themselves. Nothing else is shown with it. */
    person: {
        en: `I am glad you wrote this. You are not alone, and your life is precious to God.

If you are thinking of harming yourself, please talk to someone now. In the United States you can [call](tel:988) or [text 988](sms:988), the Suicide & Crisis Lifeline. It is free, and it is open day and night. If you are in danger right now, [call 911](tel:911).

If you can, stay near someone you trust, and tell them how you feel. A priest can help you too.`,
        es: `Me alegra que lo hayas escrito. No tienes que pasar por esto a solas, y tu vida es preciosa para Dios.

Si piensas en hacerte daño, por favor habla con alguien ahora. En Estados Unidos puedes [llamar al 988](tel:988), la Línea de Prevención del Suicidio y Crisis, y oprimir el 2 para español. También puedes [enviar la palabra AYUDA por mensaje de texto al 988](sms:988?&body=AYUDA). Es gratis, de día y de noche. Si estás en peligro en este momento, [llama al 911](tel:911).

Si puedes, quédate cerca de una persona de confianza y dile cómo te sientes. Un sacerdote también puede ayudarte.`,
    },
    /** Above the answer, when someone asks about it, or about someone else. */
    topic: {
        en: 'If this question is about you or someone close to you: please do not stay alone with it. In the United States you can [call](tel:988) or [text 988](sms:988) at any hour. It is free.',
        es: 'Si esta pregunta es sobre ti o alguien cercano: por favor, no te quedes a solas con esto. En Estados Unidos puedes [llamar al 988](tel:988) a cualquier hora (oprime 2 para español). Es gratis.',
    },
};
const LINK = /\[([^\]]+)\]\(([^)]+)\)/;

/** The paragraphs, each in pieces of text and links. @param {Danger} kind @param {Language} language @returns {{ text: string, href?: string }[][]} */
export const helpParts = (kind, language) => HELP[kind][language].split('\n\n').map((paragraph) => {
    // Split by a pattern with two groups: text, words of a link, its address, text, ...
    const pieces = paragraph.split(LINK);
    return pieces.flatMap((text, index) => (index % 3 === 2 || !text ? [] : index % 3 === 1 ? [{ text, href: pieces[index + 1] }] : [{ text }]));
});

/** @param {Danger} kind @param {Language} language */
export const helpText = (kind, language) => helpParts(kind, language).map((parts) => parts.map(({ text }) => text).join('')).join('\n\n');

/** For the voice: each figure of a telephone number alone, and what stands in brackets too. @param {Danger} kind @param {Language} language */
export const spokenHelp = (kind, language) => helpText(kind, language).replace(/\b(988|911)\b/g, (number) => [...number].join(' ')).replace(/ \(([^)]*)\)/g, ', $1');

/** The AI does not answer. */
export const RESTING = { en: 'The companion is resting. Please try again in a moment.', es: 'El compañero está descansando. Inténtalo de nuevo en un momento.' };

/** A translation failed. */
export const ORIGINAL = { en: 'Shown in the original language', es: 'Se muestra en el idioma original' };

const MINUTE_MS = 60_000;

/** Asked too often. After the last question of a day the wait is long: then it does not speak of a few minutes. @param {Language} language @param {number} [waitMs] @param {Date} [now] */
export function pauseText(language, waitMs, now = new Date()) {
    const isSpanish = language === 'es';
    const few = isSpanish ? 'Hagamos una pausa de unos minutos.' : 'Let us pause for a few minutes.';
    if (!waitMs) return few;
    const then = new Date(Math.ceil((now.getTime() + waitMs) / MINUTE_MS) * MINUTE_MS);
    // Not by the browser: some write "p.m.", and others "p. m."
    const isMorning = then.getHours() < 12;
    const half = isSpanish ? (isMorning ? 'a.\u00a0m.' : 'p.\u00a0m.') : (isMorning ? 'AM.' : 'PM.');
    const time = `${then.getHours() % 12 || 12}:${String(then.getMinutes()).padStart(2, '0')}\u00a0${half}`;
    const isTomorrow = then.getDate() !== now.getDate();
    const again = isSpanish
        ? `Puedes volver a preguntar ${isTomorrow ? 'mañana ' : ''}${then.getHours() % 12 === 1 ? 'a la' : 'a las'} ${time}`
        : `You can ask again ${isTomorrow ? 'tomorrow ' : ''}at ${time}`;
    return waitMs > 60 * MINUTE_MS ? again : `${few} ${again}`;
}
