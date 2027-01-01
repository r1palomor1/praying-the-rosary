/** Translates what the AI wrote, when someone reads it in the other language. Never a prayer, and never the Bible. */
import type { Language } from '../types';
import { apiPost } from './apiClient';

/** All texts in one request. Null when there is no good translation: then the text stays in its own language. */
export async function translateTexts(texts: string[], from: Language, to: Language): Promise<string[] | null> {
    try {
        const { translated } = await apiPost<{ translated?: unknown }>('translate', { texts, from, to });
        const isWhole = Array.isArray(translated) && translated.length === texts.length && translated.every((text, index) => typeof text === 'string' && (text.trim() !== '' || !texts[index].trim()));
        return isWhole ? (translated as string[]) : null;
    } catch (error) {
        console.warn('[Translation]', error);
        return null;
    }
}
