import { describe, expect, it } from 'vitest';
import { helpParts, helpText, ORIGINAL, pauseText, RESTING, spokenHelp } from './aiTexts';

/** Word for word as the owner approved them on January 1, 2027. */
const APPROVED = {
    person: {
        en: `I am glad you wrote this. You are not alone, and your life is precious to God.

If you are thinking of harming yourself, please talk to someone now. In the United States you can call or text 988, the Suicide & Crisis Lifeline. It is free, and it is open day and night. If you are in danger right now, call 911.

If you can, stay near someone you trust, and tell them how you feel. A priest can help you too.`,
        es: `Me alegra que lo hayas escrito. No tienes que pasar por esto a solas, y tu vida es preciosa para Dios.

Si piensas en hacerte daño, por favor habla con alguien ahora. En Estados Unidos puedes llamar al 988, la Línea de Prevención del Suicidio y Crisis, y oprimir el 2 para español. También puedes enviar la palabra AYUDA por mensaje de texto al 988. Es gratis, de día y de noche. Si estás en peligro en este momento, llama al 911.

Si puedes, quédate cerca de una persona de confianza y dile cómo te sientes. Un sacerdote también puede ayudarte.`,
    },
    topic: {
        en: 'If this question is about you or someone close to you: please do not stay alone with it. In the United States you can call or text 988 at any hour. It is free.',
        es: 'Si esta pregunta es sobre ti o alguien cercano: por favor, no te quedes a solas con esto. En Estados Unidos puedes llamar al 988 a cualquier hora (oprime 2 para español). Es gratis.',
    },
};

describe.each(['en', 'es'] as const)('%s', (language) => {
    it.each(['person', 'topic'] as const)('the help for a %s has the words that were approved', (kind) => {
        expect(helpText(kind, language)).toBe(APPROVED[kind][language]);
        expect(helpParts(kind, language).map((parts) => parts.map(({ text }) => text).join('')).join('\n\n')).toBe(APPROVED[kind][language]);
    });

    it('every number can be tapped', () => {
        const links = (kind: 'person' | 'topic') => helpParts(kind, language).flat().flatMap(({ href }) => href ?? []);
        const text = language === 'es' ? 'sms:988?&body=AYUDA' : 'sms:988';
        expect(links('person')).toEqual(['tel:988', text, 'tel:911']);
        expect(links('topic')).toEqual(language === 'es' ? ['tel:988'] : ['tel:988', 'sms:988']);
    });
});

it('the voice says 9 8 8, not nine hundred and eighty-eight, and leaves nothing out', () => {
    expect(spokenHelp('person', 'en')).toContain('call or text 9 8 8, the Suicide');
    expect(spokenHelp('person', 'en')).toContain('call 9 1 1.');
    expect(spokenHelp('topic', 'es')).toContain('llamar al 9 8 8 a cualquier hora, oprime 2 para español. Es gratis.');
});

it('the short ones', () => {
    expect(RESTING).toEqual({ en: 'The companion is resting. Please try again in a moment.', es: 'El compañero está descansando. Inténtalo de nuevo en un momento.' });
    expect(ORIGINAL).toEqual({ en: 'Shown in the original language', es: 'Se muestra en el idioma original' });
});

describe('asked too often: it says when the next question may come', () => {
    const MINUTE = 60_000;
    const now = new Date(2027, 0, 1, 15, 37, 10);
    const pause = (language: 'en' | 'es', waitMs?: number, at = now) => pauseText(language, waitMs, at).replace(/\s/g, ' ');

    it('never too early: a begun minute counts as a whole one', () => {
        expect(pause('en', 4 * MINUTE)).toBe('Let us pause for a few minutes. You can ask again at 3:42 PM.');
        expect(pause('es', 4 * MINUTE)).toBe('Hagamos una pausa de unos minutos. Puedes volver a preguntar a las 3:42 p. m.');
    });
    it('one o’clock is "la una" in Spanish', () => {
        expect(pause('es', 2 * MINUTE, new Date(2027, 0, 1, 13, 1, 0))).toBe('Hagamos una pausa de unos minutos. Puedes volver a preguntar a la 1:03 p. m.');
    });
    it('without a time it gives none', () => {
        expect(pause('en')).toBe('Let us pause for a few minutes.');
        expect(pause('es')).toBe('Hagamos una pausa de unos minutos.');
    });
    it('after the last question of a day it does not speak of a few minutes', () => {
        expect(pause('en', 3 * 60 * MINUTE)).toBe('You can ask again at 6:38 PM.');
        expect(pause('en', 20 * 60 * MINUTE)).toBe('You can ask again tomorrow at 11:38 AM.');
        expect(pause('es', 20 * 60 * MINUTE)).toBe('Puedes volver a preguntar mañana a las 11:38 a. m.');
    });
});
