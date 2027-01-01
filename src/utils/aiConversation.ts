/** What a talk with the AI companion is made of: the thread that goes along, and what the voice reads. */
import type { Language } from '../types';
import { sanitizeAIResponseForSpeech } from './textSanitizer';

export interface ChatMessage {
    id: string;
    role: 'user' | 'ai';
    content: string;
    isError?: boolean;
    /** The approved words for someone in danger, or about it. They are no answer of the AI. */
    help?: 'person' | 'topic';
}
export type Turn = Pick<ChatMessage, 'role' | 'content'>;

/** The server takes no more. */
const MOST_MESSAGES = 6;
const LONGEST = 1_200;
/** As the server reads them. */
export const LONGEST_QUESTION = 1_000;
export const LONGEST_THEME = 4_000;

/** The last questions that were answered by the AI, each with its answer. So "And why?" has a meaning. */
export function lastTurns(messages: readonly ChatMessage[]): Turn[] {
    return messages
        .filter(({ help }) => !help)
        .flatMap((question, index, all): Turn[] => {
            const answer = all[index + 1];
            return question.role === 'user' && answer?.role === 'ai' && !answer.isError ? [question, answer] : [];
        })
        .slice(-MOST_MESSAGES)
        .map(({ role, content }) => ({ role, content: content.slice(0, LONGEST) }));
}

/** One paragraph after the other. The voices divide them into sentences themselves, and know that "St. Paul" is not two. */
export const spokenParagraphs = (answer: string, language: Language): string[] =>
    answer.split(/\n+/).map((paragraph) => sanitizeAIResponseForSpeech(paragraph, language).replace(/\s+([.,;:!?])/g, '$1')).filter((words) => /\p{L}/u.test(words));
