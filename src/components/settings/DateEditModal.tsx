import { useId, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { Language } from '../../types';
import { localISODate } from '../../utils/dates';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

interface DateEditModalProps {
    onClose: () => void;
    rosaryStartDate: string;
    sacredStartDate: string;
    bibleStartDate: string;
    onRosaryDateChange: (date: string) => void;
    onSacredDateChange: (date: string) => void;
    onBibleDateChange: (date: string) => void;
    language: Language;
}

const TEXT = {
    en: {
        title: 'Edit Progress Tracking',
        rosary: 'Rosary Start Date', sacred: 'Sacred Prayers Start Date', bible: 'Bible in a Year Start Date',
        today: 'Today', thisMonth: 'This Month', thisYear: 'This Year',
        clear: 'Clear', apply: 'Apply Changes', cancel: 'Cancel', close: 'Close',
    },
    es: {
        title: 'Editar Seguimiento',
        rosary: 'Fecha de Inicio del Rosario', sacred: 'Fecha de Inicio de Oraciones Sagradas', bible: 'Inicio Biblia en un Año',
        today: 'Hoy', thisMonth: 'Este Mes', thisYear: 'Este Año',
        clear: 'Borrar', apply: 'Aplicar Cambios', cancel: 'Cancelar', close: 'Cerrar',
    },
};

function DateChoice({ label, value, onChange, t }: { label: string; value: string; onChange: (date: string) => void; t: (typeof TEXT)[Language] }) {
    const id = useId();
    const today = localISODate();
    const quick = [[t.today, today], [t.thisMonth, `${today.slice(0, 8)}01`], [t.thisYear, `${today.slice(0, 5)}01-01`]];
    return (
        <div className="settings-date-group" role="group" aria-labelledby={id}>
            <label id={id} htmlFor={`${id}-date`} className="settings-date-label">
                <Calendar className="settings-icon" size={20} aria-hidden="true" />
                {label}
            </label>
            <div className="settings-date-line">
                <input id={`${id}-date`} type="date" value={value} onChange={(event) => onChange(event.target.value)} className="settings-date-input" max={today} />
                {value && <Button look="quiet" onClick={() => onChange('')}>{t.clear}</Button>}
            </div>
            <div className="settings-date-line">
                {quick.map(([name, date]) => <button key={name} type="button" className="settings-date-quick" onClick={() => onChange(date)}>{name}</button>)}
            </div>
        </div>
    );
}

/** From which day each prayer counts. Nothing changes before "Apply Changes". */
export function DateEditModal({ onClose, rosaryStartDate, sacredStartDate, bibleStartDate, onRosaryDateChange, onSacredDateChange, onBibleDateChange, language }: DateEditModalProps) {
    const t = TEXT[language];
    const [rosaryDate, setRosaryDate] = useState(rosaryStartDate);
    const [sacredDate, setSacredDate] = useState(sacredStartDate);
    const [bibleDate, setBibleDate] = useState(bibleStartDate);

    const handleApply = () => {
        onRosaryDateChange(rosaryDate);
        onSacredDateChange(sacredDate);
        onBibleDateChange(bibleDate);
        onClose();
    };

    return (
        <Dialog
            className="settings-dates"
            title={t.title}
            closeLabel={t.close}
            onClose={onClose}
            footer={(
                <>
                    <Button look="secondary" onClick={onClose}>{t.cancel}</Button>
                    <Button onClick={handleApply}>{t.apply}</Button>
                </>
            )}
        >
            <DateChoice label={t.rosary} value={rosaryDate} onChange={setRosaryDate} t={t} />
            <DateChoice label={t.sacred} value={sacredDate} onChange={setSacredDate} t={t} />
            <DateChoice label={t.bible} value={bibleDate} onChange={setBibleDate} t={t} />
        </Dialog>
    );
}
