import { CalendarDays, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PLAN_DAYS, dateOfPlanDay } from '../../utils/biblePlanDay';
import { periodName } from '../../utils/biblePlans';
import { localISODate, parseLocalDate } from '../../utils/dates';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import './DayHeader.css';

const WORDS = {
    en: { day: 'Day', before: 'The day before', after: 'The day after', calendar: 'View Progress', read: 'read', left: 'min left', listen: 'Listen', on: 'Go on', again: 'Listen again', pause: 'Pause', back: 'Back to day' },
    es: { day: 'Día', before: 'El día anterior', after: 'El día siguiente', calendar: 'Ver progreso', read: 'leído', left: 'min restantes', listen: 'Escuchar', on: 'Seguir', again: 'Escuchar otra vez', pause: 'Pausar', back: 'Volver al día' },
};

export type Listening = 'new' | 'begun' | 'read' | 'playing' | 'paused';

interface DayHeaderProps {
    day: number;
    period: string;
    startDate: string | null;
    /** The day that the plan asks for. */
    planDay: number;
    /** From 0 to 100. */
    progress: number;
    /** What is left to read or, when all of it was read, how long it takes. */
    minutes: number;
    listening: Listening;
    /** There is a text to read. */
    canListen: boolean;
    onListen: () => void;
    onDay: (day: number) => void;
    onCalendar: () => void;
}

/** Which day it is, how much of it was read, and one large button to listen. */
export function DayHeader({ day, period, startDate, planDay, progress, minutes, listening, canListen, onListen, onDay, onCalendar }: DayHeaderProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const date = parseLocalDate(dateOfPlanDay(startDate, day, localISODate())).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const words = { new: t.listen, begun: t.on, read: t.again, playing: t.pause, paused: t.on }[listening];
    const percent = Math.round(progress);

    return (
        <div className="bible-day-header">
            <div className="bible-day-which">
                <IconButton label={t.before} disabled={day <= 1} onClick={() => onDay(day - 1)}><ChevronLeft size={26} /></IconButton>
                <div className="bible-day-name" aria-live="polite">
                    <span className="bible-day-date">{date}</span>
                    <strong>{t.day} {day}</strong>
                </div>
                <IconButton label={t.after} disabled={day >= PLAN_DAYS} onClick={() => onDay(day + 1)}><ChevronRight size={26} /></IconButton>
            </div>
            <p className="bible-day-period"><Icon name="church" size={16} />{periodName(period, language)}</p>

            <div className="bible-day-progress">
                <div>
                    <div className="bible-day-numbers">
                        <span className="bible-day-percent">{percent}% {t.read}</span>
                        {percent < 100 && minutes > 0 && <span>{minutes} {t.left}</span>}
                    </div>
                    <div className="bible-day-line"><i style={{ width: `${progress}%` }} /></div>
                </div>
                <IconButton label={t.calendar} onClick={onCalendar}><CalendarDays size={24} /></IconButton>
            </div>

            <Button className="bible-day-listen" onClick={onListen} disabled={!canListen}>
                {listening === 'playing' ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : listening === 'read' ? <RotateCcw size={20} strokeWidth={2.5} /> : <Play size={22} fill="currentColor" />}
                {words}{listening !== 'playing' && minutes > 0 && ` · ${minutes} min`}
            </Button>
            {day !== planDay && <Button look="quiet" onClick={() => onDay(planDay)}>{t.back} {planDay}</Button>}
        </div>
    );
}
