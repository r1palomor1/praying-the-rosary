import { useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { mysterySets } from '../data/mysteries';
import { addRosary, removeRosary, rosariesOn } from '../services/calendarEdits';
import type { DayOfWeek, Language, MysterySetType } from '../types';
import { parseLocalDate } from '../utils/dates';
import { getMysteryForDay } from '../utils/mysterySelector';
import { ConfirmModal } from './ConfirmModal';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { Sheet } from './ui/Sheet';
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

    const date = parseLocalDate(day);
    const dayName = new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'full' }).format(date);
    const prayed = rosariesOn(day);
    const traditional = getMysteryForDay(WEEK[date.getDay()]);
    const free = mysterySets.map((set) => set.type).filter((type) => !prayed.includes(type));
    const [chosen, setChosen] = useState<MysterySetType | undefined>(() => (free.includes(traditional) ? traditional : free[0]));
    const [toRemove, setToRemove] = useState<MysterySetType | null>(null);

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
            <Sheet accent="gold" className="day-sheet" title={dayName.charAt(0).toUpperCase() + dayName.slice(1)} closeLabel={t.close} onClose={onClose}>
                {prayed.length === 0 ? <p className="day-sheet-empty">{t.none}</p> : (
                    <ul className="day-sheet-list">
                        {prayed.map((type) => (
                            <li key={type} className="day-sheet-entry">
                                <span className="day-sheet-dot" style={{ backgroundColor: colorOf(type) }} aria-hidden="true" />
                                <span className="day-sheet-name">{nameOf(type)}</span>
                                <IconButton label={t.remove(nameOf(type))} onClick={() => setToRemove(type)}>
                                    <Trash2 size={20} />
                                </IconButton>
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
                        <Button wide className="day-sheet-add" onClick={handleAdd}>
                            <Plus size={20} aria-hidden="true" />
                            {t.add}
                        </Button>
                    </fieldset>
                )}
            </Sheet>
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
