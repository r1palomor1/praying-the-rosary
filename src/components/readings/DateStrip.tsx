import { useRef } from 'react';
import { CalendarDays, Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { addDays, diffDays, parseLocalDate } from '../../utils/dates';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import './DateStrip.css';

const WORDS = {
    en: { days: 'Choose a day', yesterday: 'Yesterday', today: 'Today', tomorrow: 'Tomorrow', read: 'read', choose: 'Select Date', back: 'Back to today' },
    es: { days: 'Elegir un día', yesterday: 'Ayer', today: 'Hoy', tomorrow: 'Mañana', read: 'leído', choose: 'Elegir fecha', back: 'Volver a hoy' },
};
const SHOWN = 7;

interface DateStripProps {
    /** All days are YYYY-MM-DD. */
    date: string;
    today: string;
    /** The last day for which there are texts. */
    lastDay: string;
    /** The days on which everything was read. */
    readDays: ReadonlySet<string>;
    onDate: (date: string) => void;
}

/** A week of days, with yesterday, today and tomorrow in it. A day that was read has a check, and no other day asks for anything. */
export function DateStrip({ date, today, lastDay, readDays, onDate }: DateStripProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const picker = useRef<HTMLInputElement>(null);
    const locale = language === 'es' ? 'es-ES' : 'en-US';
    const named = (day: string, format: Intl.DateTimeFormatOptions) => parseLocalDate(day).toLocaleDateString(locale, format);
    const nameOf = (day: string) => ({ '-1': t.yesterday, 0: t.today, 1: t.tomorrow })[String(diffDays(today, day))];

    // The days until tomorrow, or else the chosen day in the middle
    const ahead = diffDays(today, date);
    const end = ahead <= 1 && ahead > 1 - SHOWN ? addDays(today, 1) : [addDays(date, 3), lastDay].sort()[0];
    const days = Array.from({ length: SHOWN }, (_, index) => addDays(end, index - SHOWN + 1));

    const openPicker = () => {
        try {
            picker.current?.showPicker();
        } catch {
            picker.current?.click();
        }
    };

    return (
        <div className="date-strip">
            <div className="date-strip-head">
                <p className="date-strip-date" aria-live="polite">{named(date, { weekday: 'long', month: 'long', day: 'numeric', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })}</p>
                <div className="date-strip-picker">
                    <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" value={date} max={lastDay} onChange={({ target }) => { if (target.value && target.value <= lastDay) onDate(target.value); }} />
                    <IconButton label={t.choose} onClick={openPicker}><CalendarDays size={24} /></IconButton>
                </div>
            </div>
            <div className="date-strip-days" role="group" aria-label={t.days}>
                {days.map((day) => {
                    const isRead = readDays.has(day);
                    return (
                        <button
                            key={day}
                            type="button"
                            className={`date-strip-day ${day === today ? 'is-today' : ''}`}
                            aria-current={day === date ? 'date' : undefined}
                            aria-label={[nameOf(day), named(day, { weekday: 'long', month: 'long', day: 'numeric' }), isRead && t.read].filter(Boolean).join(', ')}
                            onClick={() => onDate(day)}
                        >
                            <small>{day === today ? t.today : named(day, { weekday: 'short' }).replace('.', '')}</small>
                            <strong>{Number(day.slice(8))}</strong>
                            <span className="date-strip-mark">{isRead && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
                        </button>
                    );
                })}
            </div>
            {!days.includes(today) && <Button look="quiet" onClick={() => onDate(today)}>{t.back}</Button>}
        </div>
    );
}
