import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { useBibleProgress } from '../hooks/useBibleProgress';
import { PLAN_DAYS, dateOfPlanDay } from '../utils/biblePlanDay';
import { diffDays, localISODate, parseLocalDate } from '../utils/dates';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { IconButton } from './ui/IconButton';
import './BibleProgressModal.css';

const WORDS = {
    en: {
        title: 'My year', close: 'Close', read: 'Days read', open: 'Days waiting', toCome: 'Days to come', progress: 'Read',
        previousMonth: 'Previous month', nextMonth: 'Next month', day: 'Day', isRead: 'read', isOpen: 'waiting for you', isToday: 'today', catchUp: 'Catch up',
    },
    es: {
        title: 'Mi año', close: 'Cerrar', read: 'Días leídos', open: 'Días pendientes', toCome: 'Días por venir', progress: 'Leído',
        previousMonth: 'Mes anterior', nextMonth: 'Mes siguiente', day: 'Día', isRead: 'leído', isOpen: 'te espera', isToday: 'hoy', catchUp: 'Ponerse al día',
    },
};

interface BibleProgressModalProps {
    progress: ReturnType<typeof useBibleProgress>;
    /** The day that is open: the calendar begins with its month. */
    day: number;
    onClose: () => void;
    onDaySelect: (day: number) => void;
    onCatchUp: () => void;
}

/** How far the year is, and a calendar in which every day of the plan can be opened. */
export function BibleProgressModal({ progress: { completedDays, openDays, bibleStartDate }, day: openedDay, onClose, onDaySelect, onCatchUp }: BibleProgressModalProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const locale = language === 'es' ? 'es-ES' : 'en-US';
    const today = localISODate();
    const [month, setMonth] = useState(() => {
        const opened = parseLocalDate(dateOfPlanDay(bibleStartDate, openedDay, today));
        return new Date(opened.getFullYear(), opened.getMonth(), 1);
    });
    const goTo = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

    const read = new Set(completedDays);
    const open = new Set(openDays);
    const percent = Math.round((read.size / PLAN_DAYS) * 100);
    const lastOfMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const dates = Array.from({ length: lastOfMonth }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1));
    // A Sunday, and the six days after it
    const weekdays = Array.from({ length: 7 }, (_, index) => new Date(2027, 0, 3 + index).toLocaleDateString(locale, { weekday: 'short' }).replace('.', ''));

    return (
        <Dialog title={t.title} closeLabel={t.close} accent="bible" onClose={onClose}>
            <div className="bible-calendar">
                <dl className="bible-calendar-numbers">
                    <div><dd>{read.size}</dd><dt>{t.read}</dt></div>
                    <div><dd>{openDays.length}</dd><dt>{t.open}</dt></div>
                    <div><dd>{Math.max(0, PLAN_DAYS - read.size - openDays.length)}</dd><dt>{t.toCome}</dt></div>
                </dl>
                <div className="bible-calendar-line" role="progressbar" aria-label={t.progress} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                    <i style={{ width: `${percent}%` }} />
                </div>
                {openDays.length > 0 && <Button look="secondary" wide onClick={onCatchUp}>{t.catchUp}</Button>}

                <div className="bible-calendar-month">
                    <IconButton label={t.previousMonth} onClick={() => goTo(-1)}><ChevronLeft size={22} /></IconButton>
                    <h3 aria-live="polite">{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</h3>
                    <IconButton label={t.nextMonth} onClick={() => goTo(1)}><ChevronRight size={22} /></IconButton>
                </div>
                <div className="bible-calendar-days">
                    {weekdays.map((name) => <span key={name} className="bible-calendar-weekday" aria-hidden="true">{name}</span>)}
                    {dates.map((date, index) => {
                        const iso = localISODate(date);
                        const day = bibleStartDate ? diffDays(bibleStartDate, iso) + 1 : 0;
                        const style = index === 0 ? { gridColumnStart: date.getDay() + 1 } : undefined;
                        if (day < 1 || day > PLAN_DAYS) return <span key={iso} className="bible-calendar-outside" style={style}>{date.getDate()}</span>;
                        const isToday = iso === today;
                        const state = read.has(day) ? 'is-read' : open.has(day) ? 'is-open' : '';
                        const said = [`${date.toLocaleDateString(locale, { month: 'long', day: 'numeric' })}, ${t.day} ${day}`, isToday && t.isToday, read.has(day) ? t.isRead : open.has(day) && t.isOpen];
                        return (
                            <button
                                key={iso}
                                type="button"
                                className={`bible-calendar-day ${state} ${isToday ? 'is-today' : ''}`}
                                style={style}
                                aria-label={said.filter(Boolean).join(', ')}
                                aria-current={day === openedDay ? 'true' : undefined}
                                onClick={() => { onDaySelect(day); onClose(); }}
                            >
                                <span className="bible-calendar-date">{date.getDate()}</span>
                                {read.has(day) ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <small>{t.day} {day}</small>}
                            </button>
                        );
                    })}
                </div>
            </div>
        </Dialog>
    );
}
