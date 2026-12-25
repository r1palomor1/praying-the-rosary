import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { mysterySets } from '../data/mysteries';
import { useBackToClose } from '../navigation/useBack';
import { addRosary, removeRosary, rosariesOn } from '../services/calendarEdits';
import type { DayOfWeek, Language, MysterySetType } from '../types';
import { parseLocalDate } from '../utils/dates';
import { getMysteryForDay } from '../utils/mysterySelector';
import { ConfirmModal } from './ConfirmModal';
import './DayEditorSheet.css';

const UNDO_FOR_MS = 8000;
const WEEK: readonly DayOfWeek[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const TEXT = {
    en: {
        close: 'Close',
        none: 'No Rosary on this day.',
        add: 'Add a Rosary',
        choose: 'Which mysteries did you pray?',
        traditional: 'Traditional for this day',
        remove: (name: string) => `Remove ${name}`,
        confirmTitle: 'Remove this Rosary?',
        confirmMessage: (name: string, day: string) => `${name}, ${day}. Your streak and totals may change.`,
        confirm: 'Remove',
        cancel: 'Cancel',
        added: 'Rosary added.',
        removed: 'Rosary removed.',
        undo: 'Undo',
    },
    es: {
        close: 'Cerrar',
        none: 'Ningún Rosario en este día.',
        add: 'Añadir un Rosario',
        choose: '¿Qué misterios rezaste?',
        traditional: 'Los tradicionales de este día',
        remove: (name: string) => `Quitar ${name}`,
        confirmTitle: '¿Quitar este Rosario?',
        confirmMessage: (name: string, day: string) => `${name}, ${day}. Tu racha y tus totales pueden cambiar.`,
        confirm: 'Quitar',
        cancel: 'Cancelar',
        added: 'Rosario añadido.',
        removed: 'Rosario quitado.',
        undo: 'Deshacer',
    },
};

interface DayEditorSheetProps {
    /** `YYYY-MM-DD` */
    day: string;
    language: Language;
    nameOf: (mysteryType: MysterySetType) => string;
    colorOf: (mysteryType: MysterySetType) => string;
    onClose: () => void;
}

/** Shows the Rosaries of one day, and lets someone add a forgotten one or remove a wrong one. */
export function DayEditorSheet({ day, language, nameOf, colorOf, onClose }: DayEditorSheetProps) {
    const { showToast } = useToast();
    const t = TEXT[language];
    const id = useId();
    const closeButton = useRef<HTMLButtonElement>(null);
    useBackToClose(true, onClose);

    const date = parseLocalDate(day);
    const dayName = new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'full' }).format(date);
    const prayed = rosariesOn(day);
    const traditional = getMysteryForDay(WEEK[date.getDay()]);
    const free = mysterySets.map((set) => set.type).filter((type) => !prayed.includes(type));
    const [chosen, setChosen] = useState<MysterySetType | undefined>(() => (free.includes(traditional) ? traditional : free[0]));
    const [toRemove, setToRemove] = useState<MysterySetType | null>(null);

    // Focus moves into the sheet, and back to the day when it closes
    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        closeButton.current?.focus();
        return () => opener?.focus();
    }, []);

    const handleAdd = () => {
        if (!chosen || !addRosary(day, chosen)) return;
        onClose();
        showToast(t.added, 'success', 3000);
    };

    const handleRemove = () => {
        const undo = toRemove && removeRosary(day, toRemove);
        setToRemove(null);
        if (!undo) return;
        onClose();
        showToast(t.removed, 'info', UNDO_FOR_MS, { label: t.undo, onClick: undo });
    };

    return (
        <>
            <div className="day-sheet-overlay" onClick={onClose}>
                <div
                    className="day-sheet"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={`${id}-title`}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
                >
                    <div className="day-sheet-header">
                        <h2 id={`${id}-title`} className="day-sheet-title">{dayName}</h2>
                        <button ref={closeButton} type="button" className="day-sheet-icon-button" onClick={onClose} aria-label={t.close}>
                            <X size={22} />
                        </button>
                    </div>

                    {prayed.length === 0 ? <p className="day-sheet-empty">{t.none}</p> : (
                        <ul className="day-sheet-list">
                            {prayed.map((type) => (
                                <li key={type} className="day-sheet-entry">
                                    <span className="day-sheet-dot" style={{ backgroundColor: colorOf(type) }} aria-hidden="true" />
                                    <span className="day-sheet-name">{nameOf(type)}</span>
                                    <button type="button" className="day-sheet-icon-button" onClick={() => setToRemove(type)} aria-label={t.remove(nameOf(type))}>
                                        <Trash2 size={20} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    {free.length > 0 && (
                        <fieldset className="day-sheet-choices">
                            <legend>{t.choose}</legend>
                            {free.map((type) => (
                                <label key={type} className="day-sheet-choice">
                                    <input type="radio" name={`${id}-mystery`} checked={chosen === type} onChange={() => setChosen(type)} />
                                    <span className="day-sheet-dot" style={{ backgroundColor: colorOf(type) }} aria-hidden="true" />
                                    <span className="day-sheet-name">
                                        {nameOf(type)}
                                        {type === traditional && <small>{t.traditional}</small>}
                                    </span>
                                </label>
                            ))}
                            <button type="button" className="day-sheet-add" onClick={handleAdd}>
                                <Plus size={20} aria-hidden="true" />
                                {t.add}
                            </button>
                        </fieldset>
                    )}
                </div>
            </div>
            <ConfirmModal
                isOpen={toRemove !== null}
                title={t.confirmTitle}
                message={toRemove ? t.confirmMessage(nameOf(toRemove), dayName) : ''}
                confirmText={t.confirm}
                cancelText={t.cancel}
                closeLabel={t.close}
                onConfirm={handleRemove}
                onCancel={() => setToRemove(null)}
            />
        </>
    );
}
