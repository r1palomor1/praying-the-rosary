import { BookOpen, CalendarClock, Sun } from 'lucide-react';
import { goOnWithToday, moveOf, movePlan, readMissedFirst } from '../../bible/catchUp';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import type { useBibleProgress } from '../../hooks/useBibleProgress';
import type { Language } from '../../types';
import { PLAN_DAYS } from '../../utils/biblePlanDay';
import { START_OF_PLAN } from '../../utils/biblePlans';
import { addDays, diffDays, localISODate, parseLocalDate } from '../../utils/dates';
import { Sheet } from '../ui/Sheet';
import './CatchUpSheet.css';

const dateText = (iso: string, language: Language, withYear = false) =>
    parseLocalDate(iso).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { month: 'long', day: 'numeric', ...(withYear && { year: 'numeric' }) });

/** With more open days than this, two days in one are no real help. */
const MOST_DAYS_TWICE = 30;

const WORDS = {
    en: {
        title: 'Catch up', close: 'Close', undo: 'Undo', full: 'There is not enough room. Nothing was changed.',
        lead: (days: number) => (days === 1 ? 'One day is waiting for you.' : `${days} days are waiting for you.`),
        calm: 'Everything you have read stays read. Choose how you would like to go on.',
        missed: 'Read the missed days first',
        missedText: (day: number) => `You go on with day ${day}, and then one day after the other.`,
        twice: (days: number, date: string) => (days === 1 ? ' With two days today, you will have caught up.' : ` With two days each day, you will have caught up by ${date}.`),
        today: 'Go on with today',
        todayText: (day: number, days: number) => `You read day ${day} now. The ${days === 1 ? 'other day waits' : `other ${days} days wait`} in the calendar, for whenever you like.`,
        move: 'Move my plan',
        moveText: (day: number, end: string, later: number) => `Day ${day} is today, and nothing is left behind. The year then ends on ${end}, ${later === 1 ? 'one day' : `${later} days`} later.`,
        feasts: ' The feasts of the Gospel plan, such as Easter, then come on other days.',
        done: { missed: 'The missed days come first', today: 'You go on with today', move: 'Your plan was moved' },
    },
    es: {
        title: 'Ponerse al día', close: 'Cerrar', undo: 'Deshacer', full: 'No hay suficiente espacio. No se cambió nada.',
        lead: (days: number) => (days === 1 ? 'Un día te está esperando.' : `${days} días te están esperando.`),
        calm: 'Todo lo que has leído sigue leído. Elige cómo quieres seguir.',
        missed: 'Leer primero los días pendientes',
        missedText: (day: number) => `Sigues con el día ${day}, y después un día tras otro.`,
        twice: (days: number, date: string) => (days === 1 ? ' Si hoy lees dos días, ya estás al día.' : ` Si lees dos días cada día, estarás al día el ${date}.`),
        today: 'Seguir con el día de hoy',
        todayText: (day: number, days: number) => `Ahora lees el día ${day}. ${days === 1 ? 'El otro día espera' : `Los otros ${days} días esperan`} en el calendario, para cuando quieras.`,
        move: 'Mover mi plan',
        moveText: (day: number, end: string, later: number) => `El día ${day} es hoy, y no queda nada atrás. El año termina entonces el ${end}, ${later === 1 ? 'un día' : `${later} días`} después.`,
        feasts: ' Las fiestas del plan del Evangelio, como la Pascua, caen entonces en otros días.',
        done: { missed: 'Primero vienen los días pendientes', today: 'Sigues con el día de hoy', move: 'Tu plan se movió' },
    },
};

interface CatchUpSheetProps {
    progress: ReturnType<typeof useBibleProgress>;
    onClose: () => void;
}

/** After days that were not read: three ways to go on, and none of them is a reproach. */
export function CatchUpSheet({ progress: { openDays, missedDays, bibleStartDate, completedDays, plan }, onClose }: CatchUpSheetProps) {
    const { language } = useApp();
    const { showToast } = useToast();
    const t = WORDS[language];
    const today = localISODate();
    const dayOfToday = bibleStartDate ? diffDays(bibleStartDate, today) + 1 : 1;
    const isYearOver = dayOfToday > PLAN_DAYS;
    const move = moveOf({ startDate: bibleStartDate, completedDays, today });
    const count = openDays.length;

    const choose = (which: keyof typeof t.done, change: () => (() => void) | null) => {
        const undo = change();
        if (undo) showToast(t.done[which], 'success', 8000, { label: t.undo, onClick: undo });
        else showToast(t.full, 'info', 5000);
        onClose();
    };

    if (count === 0) return null;
    return (
        <Sheet title={t.title} closeLabel={t.close} accent="bible" onClose={onClose}>
            <div className="catch-up">
                <p className="catch-up-lead">{t.lead(count)}</p>
                <p>{t.calm}</p>
                <button type="button" className="catch-up-choice" onClick={() => choose('missed', readMissedFirst)}>
                    <BookOpen size={24} aria-hidden="true" />
                    <span>
                        <strong>{t.missed}</strong>
                        {t.missedText(openDays[0])}
                        {!isYearOver && count <= MOST_DAYS_TWICE && t.twice(count, dateText(addDays(today, count - 1), language))}
                    </span>
                </button>
                {!isYearOver && missedDays.length > 0 && (
                    <button type="button" className="catch-up-choice" onClick={() => choose('today', goOnWithToday)}>
                        <Sun size={24} aria-hidden="true" />
                        <span><strong>{t.today}</strong>{t.todayText(dayOfToday, count)}</span>
                    </button>
                )}
                {move && (
                    <button type="button" className="catch-up-choice" onClick={() => choose('move', movePlan)}>
                        <CalendarClock size={24} aria-hidden="true" />
                        <span><strong>{t.move}</strong>{t.moveText(move.day, dateText(move.end, language, true), move.later)}{START_OF_PLAN[plan] && t.feasts}</span>
                    </button>
                )}
            </div>
        </Sheet>
    );
}
