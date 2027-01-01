import { REFLECTION_ID, type Part } from '../../readings/parts';
import type { Language } from '../../types';
import { hasWords } from '../../utils/bibleReadings';
import { formatCitation } from '../../utils/textSanitizer';
import type { TopicOption } from '../AITopicSelectionModal';

const WORDS = {
    en: { question: 'What else would you prefer to discuss or reflect on?', general: 'General Reflection - Daily Readings' },
    es: { question: '¿Sobre qué más preferirías discutir o reflexionar?', general: 'Reflexión General - Lecturas Diarias' },
};
const beginning = (text: string) => (text.length > 90 ? text.substring(0, 90).replace(/\s+[^\s]*$/, '...') : text);

const SOURCE = 'Daily Readings';

/**
 * What the AI companion is asked about one part of the day. It gets only the name of the reading, never the official text.
 * The words of the Popes it has not read. They speak of the Gospel, so the talk is about that.
 */
export function topicOf(part: Part, parts: readonly Part[], language: Language): { topicName: string; source: string } {
    const about = part.id === REFLECTION_ID ? parts.find(({ isGospel }) => isGospel) : part;
    if (!about) return { topicName: WORDS[language].general, source: SOURCE };
    return { topicName: about.citation ? `${about.title} (${formatCitation(about.citation, language)})` : about.title, source: SOURCE };
}

/** What it can be asked about a day. */
export function topicsOfDay(parts: readonly Part[], language: Language): TopicOption[] {
    const t = WORDS[language];
    return [
        ...parts.filter(({ id, text }) => id !== REFLECTION_ID && hasWords(text)).map((part): TopicOption => ({
            ...topicOf(part, parts, language),
            id: part.id, type: 'chapter', subtitle: '', previewText: beginning(part.text),
            title: part.citation ? formatCitation(part.citation, language) : part.title,
            iconType: part.isGospel ? 'book' : 'reading', eyebrow: part.title,
        })),
        { id: 'div-general', type: 'divider', title: '', topicName: '', source: '' },
        { id: 'general', type: 'general', title: t.question, topicName: t.general, source: SOURCE, iconType: 'chat', eyebrow: 'General' },
    ];
}
