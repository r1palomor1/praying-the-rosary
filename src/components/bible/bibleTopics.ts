import type { Language } from '../../types';
import { chaptersOf, type BibleReading } from '../../utils/bibleReadings';
import { formatCitation } from '../../utils/textSanitizer';
import type { TopicOption } from '../AITopicSelectionModal';

const SOURCE = 'Bible in a Year';
const divider = (id: string): TopicOption => ({ id, type: 'divider', title: '', topicName: '', source: '', contextStr: '' });
const beginning = (text: string) => {
    const words = text.replace(/\[\d+\]\s*/g, '').trim();
    return words.length > 90 ? words.substring(0, 90).replace(/\s+[^\s]*$/, '...') : words;
};

/** What the AI companion can be asked about the readings of a day. */
export function topicsOf(readings: readonly BibleReading[], language: Language): TopicOption[] {
    const isSpanish = language === 'es';
    const loaded = readings.filter((reading) => chaptersOf(reading).length > 0);
    const options = loaded.flatMap((reading, index): TopicOption[] => {
        const chapters = chaptersOf(reading);
        const citation = formatCitation(reading.citation, language);
        return [
            ...(index > 0 ? [divider(`div-reading-${index}`)] : []),
            ...(chapters.length > 1 ? [{
                id: `sec-${index}`, type: 'section' as const, title: isSpanish ? 'Reflexiona sobre la lectura completa...' : 'Discuss the full reading...',
                subtitle: '', contextStr: '', topicName: `${reading.title} (${citation})`, source: SOURCE, previewText: '',
                iconType: 'chat' as const, eyebrow: reading.title, eyebrowHighlight: citation,
            }] : []),
            ...chapters.map(({ title, text }, at) => ({
                id: `chap-${index}-${at}`, type: 'chapter' as const, title: formatCitation(title, language), subtitle: '', contextStr: '',
                topicName: `${reading.title} (${title})`, source: SOURCE, previewText: beginning(text), iconType: 'reading' as const, eyebrow: reading.title,
            })),
        ];
    });
    return [...options, divider('div-general'), {
        id: 'general', type: 'general', title: isSpanish ? '¿Sobre qué más preferirías discutir o reflexionar?' : 'What else would you prefer to discuss or reflect on?',
        topicName: isSpanish ? 'Reflexión General' : 'General Reflection', contextStr: '', source: SOURCE, iconType: 'chat', eyebrow: 'General',
    }];
}
