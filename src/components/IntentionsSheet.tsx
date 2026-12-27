import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Check, Flame, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { numberedDecade } from '../data/mysteryNames';
import { LONGEST_INTENTION, addIntention, markAsAnswered, prayAgain, removeIntention, rewriteIntention, useIntentions, type Intention } from '../services/intentions';
import type { Language } from '../types';
import { parseLocalDate } from '../utils/dates';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { IconButton } from './ui/IconButton';
import { Sheet } from './ui/Sheet';
import { Toggle } from './ui/Toggle';
import './IntentionsSheet.css';

const WORDS = {
    en: {
        title: 'Your intentions', close: 'Close', what: 'Whom or what do you pray for?', count: (used: number) => `${used} of ${LONGEST_INTENTION}`,
        offer: 'Offer it for', rosary: 'The whole Rosary', the: 'The', add: 'Add', save: 'Save', cancel: 'Cancel',
        empty: 'What you write here is shown at the prayer of intentions, before the first mystery.',
        active: 'You pray for', answered: 'Thanksgivings', addedOn: (day: string) => `Added ${day}`, answeredOn: (day: string) => `Answered ${day}`,
        mark: 'Mark as answered', again: 'Pray for it again', edit: 'Edit', remove: 'Delete',
        nowAnswered: 'Thanks be to God. It is now under Thanksgivings.', removed: 'Intention deleted.', undo: 'Undo',
        aloud: 'Read them aloud', aloudAbout: 'After the prayer of intentions, by a voice of this device. While the phone is locked they are left out, and the Rosary goes on.',
        privacy: 'Only you see them. They stay on this device and in the backups you save, and are never sent to the AI.',
    },
    es: {
        title: 'Tus intenciones', close: 'Cerrar', what: '¿Por quién o por qué rezas?', count: (used: number) => `${used} de ${LONGEST_INTENTION}`,
        offer: 'Ofrecerla en', rosary: 'Todo el Rosario', the: 'La', add: 'Añadir', save: 'Guardar', cancel: 'Cancelar',
        empty: 'Lo que escribas aquí se muestra en la oración de las intenciones, antes del primer misterio.',
        active: 'Rezas por', answered: 'Acciones de gracias', addedOn: (day: string) => `Añadida el ${day}`, answeredOn: (day: string) => `Respondida el ${day}`,
        mark: 'Marcar como respondida', again: 'Volver a rezar por ella', edit: 'Editar', remove: 'Eliminar',
        nowAnswered: 'Demos gracias a Dios. Ahora está en Acciones de gracias.', removed: 'Intención eliminada.', undo: 'Deshacer',
        aloud: 'Leerlas en voz alta', aloudAbout: 'Después de la oración de las intenciones, con una voz de este dispositivo. Con el teléfono bloqueado se omiten, y el Rosario continúa.',
        privacy: 'Solo tú las ves. Se quedan en este dispositivo y en las copias de seguridad que guardes, y nunca se envían a la IA.',
    },
};

const DECADES = [1, 2, 3, 4, 5];
const UNDO_TIME = 8_000;

const dayText = (day: string, language: Language) =>
    parseLocalDate(day).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });

/** Someone's own list: what they pray for now, and what they give thanks for. */
export function IntentionsSheet({ onClose }: { onClose: () => void }) {
    const { language, readIntentions, setReadIntentions } = useApp();
    const { showToast } = useToast();
    const intentions = useIntentions();
    const t = WORDS[language];
    const id = useId();
    const field = useRef<HTMLTextAreaElement>(null);
    const [text, setText] = useState('');
    const [decade, setDecade] = useState(0);
    const [editedId, setEditedId] = useState<string | null>(null);
    const isEditing = intentions.some((intention) => intention.id === editedId);

    const beginWith = (intention?: Intention) => {
        setEditedId(intention?.id ?? null);
        setText(intention?.text ?? '');
        setDecade(intention?.decade ?? 0);
    };
    const save = () => {
        if (text.trim() === '') return;
        // When it cannot be stored, the words stay in the field
        if (isEditing && editedId ? rewriteIntention(editedId, text, decade) : addIntention(text, decade)) beginWith();
    };
    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        save();
    };
    const handleKey = (event: KeyboardEvent) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        save();
    };
    const edit = (intention: Intention) => {
        beginWith(intention);
        field.current?.focus();
    };
    const offerUndo = (message: string, undo: (() => void) | null) => {
        if (undo) showToast(message, 'success', UNDO_TIME, { label: t.undo, onClick: undo });
    };

    const item = (intention: Intention, about: string, buttons: ReactNode) => (
        <li key={intention.id}>
            <p id={`${id}-${intention.id}`}>{intention.text}</p>
            <small>{about}{intention.decade && ` · ${t.the} ${numberedDecade(intention.decade, language)}`}</small>
            <div className="intentions-buttons">
                {buttons}
                <IconButton label={t.remove} aria-describedby={`${id}-${intention.id}`} onClick={() => offerUndo(t.removed, removeIntention(intention.id))}><Trash2 size={20} /></IconButton>
            </div>
        </li>
    );
    const active = intentions.filter(({ state }) => state === 'active');
    const answered = intentions.filter(({ state }) => state === 'answered');

    return (
        <Sheet className="intentions" height="tall" title={t.title} closeLabel={t.close} onClose={onClose} staysOpen={text !== ''}>
            <form className="intentions-form" onSubmit={handleSubmit}>
                <label htmlFor={`${id}-text`}>{t.what}</label>
                <textarea
                    id={`${id}-text`} ref={field} rows={2} maxLength={LONGEST_INTENTION} enterKeyHint="done" autoComplete="off"
                    value={text} onChange={(event) => setText(event.target.value)} onKeyDown={handleKey} aria-describedby={`${id}-count`}
                />
                <small id={`${id}-count`}>{t.count(text.length)}</small>
                <label htmlFor={`${id}-decade`}>{t.offer}</label>
                <select id={`${id}-decade`} value={decade} onChange={(event) => setDecade(Number(event.target.value))}>
                    <option value={0}>{t.rosary}</option>
                    {DECADES.map((number) => <option key={number} value={number}>{t.the} {numberedDecade(number, language)}</option>)}
                </select>
                <div className="intentions-form-buttons">
                    {isEditing && <Button look="secondary" onClick={() => beginWith()}>{t.cancel}</Button>}
                    <Button type="submit" disabled={text.trim() === ''}>{isEditing ? t.save : t.add}</Button>
                </div>
            </form>

            {intentions.length === 0 && <EmptyState icon={<Flame size={28} aria-hidden="true" />}>{t.empty}</EmptyState>}
            {active.length > 0 && (
                <section aria-labelledby={`${id}-active`}>
                    <h3 id={`${id}-active`}>{t.active}</h3>
                    <ul className="intentions-list">
                        {active.map((intention) => item(intention, t.addedOn(dayText(intention.addedOn, language)), (
                            <>
                                <Button look="secondary" aria-describedby={`${id}-${intention.id}`} onClick={() => offerUndo(t.nowAnswered, markAsAnswered(intention.id))}>
                                    <Check size={18} aria-hidden="true" /> {t.mark}
                                </Button>
                                <IconButton label={t.edit} aria-describedby={`${id}-${intention.id}`} onClick={() => edit(intention)}><Pencil size={20} /></IconButton>
                            </>
                        )))}
                    </ul>
                </section>
            )}
            {answered.length > 0 && (
                <section aria-labelledby={`${id}-answered`}>
                    <h3 id={`${id}-answered`}>{t.answered}</h3>
                    <ul className="intentions-list">
                        {answered.map((intention) => item(intention, t.answeredOn(dayText(intention.answeredOn ?? intention.addedOn, language)), (
                            <Button look="quiet" aria-describedby={`${id}-${intention.id}`} onClick={() => prayAgain(intention.id)}>{t.again}</Button>
                        )))}
                    </ul>
                </section>
            )}

            <label className="intentions-aloud">
                <span id={`${id}-aloud`}>{t.aloud}<small>{t.aloudAbout}</small></span>
                <Toggle checked={readIntentions} onChange={setReadIntentions} />
            </label>
            <p className="intentions-privacy">{t.privacy}</p>
        </Sheet>
    );
}
