import { Flame, Pencil } from 'lucide-react';
import { numberedDecade } from '../data/mysteryNames';
import type { Intention } from '../services/intentions';
import type { Language } from '../types';
import { Button } from './ui/Button';
import './IntentionList.css';

interface IntentionListProps {
    intentions: Intention[];
    language: Language;
    /** The one that is being read aloud. */
    spokenId?: string;
    /** Where all of them are shown. Without it, they are those of one decade. */
    onEdit?: () => void;
}

const WORDS = {
    en: { yours: 'Your intentions', decade: 'This decade is offered for', edit: 'Edit your intentions', in: 'In the' },
    es: { yours: 'Tus intenciones', decade: 'Esta decena se ofrece por', edit: 'Editar tus intenciones', in: 'En la' },
};

/** What someone prays for, below the prayer of intentions or the name of a mystery. Draw it only when there is something in it. */
export function IntentionList({ intentions, language, spokenId, onEdit }: IntentionListProps) {
    const t = WORDS[language];
    return (
        <section className="intention-list">
            <h3>{onEdit ? t.yours : t.decade}</h3>
            <ul>
                {intentions.map(({ id, text, decade }) => (
                    <li key={id} className={id === spokenId ? 'is-spoken' : ''}>
                        <Flame size={18} aria-hidden="true" />
                        <span>{text}{onEdit && decade && <small>{t.in} {numberedDecade(decade, language)}</small>}</span>
                    </li>
                ))}
            </ul>
            {onEdit && <Button look="quiet" onClick={onEdit}><Pencil size={16} aria-hidden="true" /> {t.edit}</Button>}
        </section>
    );
}
