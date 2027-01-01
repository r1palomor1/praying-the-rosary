import type { Language } from '../types';
import { helpParts } from '../utils/aiTexts';
import './AIHelp.css';

/** The approved words for someone in danger, or for a question about it. Every number can be tapped. */
export function AIHelp({ kind, language }: { kind: 'person' | 'topic'; language: Language }) {
    return (
        <div className="ai-help" role="status">
            {helpParts(kind, language).map((parts, index) => (
                <p key={index}>
                    {parts.map(({ text, href }) => href
                        // "call" alone says nothing to someone who hears only the links
                        ? <a key={href} href={href} aria-label={/\d/.test(text) ? undefined : `${text} ${href.replace(/\D/g, '')}`}>{text}</a>
                        : text)}
                </p>
            ))}
        </div>
    );
}
