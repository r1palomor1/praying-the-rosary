import { REFLECTION_ID, type Part } from '../../readings/parts';
import type { Language } from '../../types';
import { hasWords } from '../../utils/bibleReadings';
import { formatCitation } from '../../utils/textSanitizer';
import type { TopicOption } from '../AITopicSelectionModal';

const WORDS = {
    en: { pope: 'Words of the Pope', question: 'What else would you prefer to discuss or reflect on?', general: 'General Reflection - Daily Readings' },
    es: { pope: 'Palabras del Papa', question: '¿Sobre qué más preferirías discutir o reflexionar?', general: 'Reflexión General - Lecturas Diarias' },
};
const beginning = (text: string) => (text.length > 90 ? text.substring(0, 90).replace(/\s+[^\s]*$/, '...') : text);

/** What the AI companion is asked about one part of the day. */
export const topicOf = ({ id, title, citation, text }: Part, language: Language) => ({
    topicName: citation ? `${title} (${formatCitation(citation, language)})` : title,
    contextStr: text,
    source: id === REFLECTION_ID ? 'Words of the Pope' : 'Daily Readings',
});

/** What it can be asked about a day. */
export function topicsOfDay(parts: readonly Part[], language: Language): TopicOption[] {
    const t = WORDS[language];
    return [
        ...parts.filter(({ text }) => hasWords(text)).map((part): TopicOption => {
            const isReflection = part.id === REFLECTION_ID;
            return {
                ...topicOf(part, language),
                id: part.id, type: 'chapter', subtitle: '', previewText: beginning(part.text),
                title: part.citation ? formatCitation(part.citation, language) : part.title,
                iconType: isReflection ? 'chat' : part.isGospel ? 'book' : 'reading',
                eyebrow: isReflection ? t.pope : part.title,
            };
        }),
        { id: 'div-general', type: 'divider', title: '', topicName: '', source: '', contextStr: '' },
        { id: 'general', type: 'general', title: t.question, topicName: t.general, contextStr: '', source: 'Daily Readings', iconType: 'chat', eyebrow: 'General' },
    ];
}
