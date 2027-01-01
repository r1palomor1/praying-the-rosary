import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Ref } from 'react';
import type { Language, MysterySetType } from '../../types';
import { parseLocalDate } from '../../utils/dates';
import { addMonths, lastDayOf, monthNumbers, type PrayerRecord } from '../../utils/prayerRecord';
import { IconButton } from '../ui/IconButton';
import { GoalLine } from './GoalLine';
import { MYSTERY_ORDER, WORDS, dateText, monthText } from './words';

interface MonthCardProps {
    /** `YYYY-MM` */
    month: string;
    record: PrayerRecord;
    mysteries: ReadonlyMap<string, MysterySetType>;
    readingDays: ReadonlySet<string>;
    today: string;
    language: Language;
    ref?: Ref<HTMLElement>;
    onMonth: (month: string) => void;
    onDay: (day: string) => void;
}

/** One month. A day can be opened to add a forgotten Rosary or remove a wrong one. */
export function MonthCard({ month, record, mysteries, readingDays, today, language, ref, onMonth, onDay }: MonthCardProps) {
    const t = WORDS[language];
    const numbers = monthNumbers(record, month, today);
    const days = Array.from({ length: Number(lastDayOf(month).slice(8)) }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
    const isNow = month === today.slice(0, 7);
    const monthName = dateText(days[0], language, { month: 'long' });
    // Of the days on the calendar: each has the colour of one Rosary
    const daysWith = (mystery: MysterySetType) => days.filter((day) => mysteries.get(day) === mystery).length;

    return (
        <section ref={ref} className="progress-card month-card">
            <div className="progress-card-header">
                <IconButton label={t.previousMonth} onClick={() => onMonth(addMonths(month, -1))}><ChevronLeft size={22} /></IconButton>
                <h2 aria-live="polite">{monthText(month, language)}</h2>
                <IconButton label={t.nextMonth} disabled={month >= today.slice(0, 7)} onClick={() => onMonth(addMonths(month, 1))}><ChevronRight size={22} /></IconButton>
            </div>

            <div className="month-days">
                {t.weekdays.map((name, index) => <span key={index} className="month-weekday" aria-hidden="true">{name}</span>)}
                {days.map((day, index) => {
                    const mystery = mysteries.get(day);
                    const isRead = readingDays.has(day);
                    return (
                        <button
                            key={day}
                            type="button"
                            className={`month-day ${mystery ? 'is-prayed' : ''} ${day === today ? 'is-today' : ''}`}
                            data-accent={mystery}
                            style={index === 0 ? { gridColumnStart: parseLocalDate(day).getDay() + 1 } : undefined}
                            disabled={day > today}
                            onClick={() => onDay(day)}
                            aria-label={`${index + 1} ${monthName}, ${mystery ? t.set[mystery] : t.noRosary}${isRead ? `, ${t.readingsRead}` : ''}`}
                            aria-current={day === today ? 'date' : undefined}
                        >
                            <span className="month-day-number">{index + 1}</span>
                            {isRead && <span className="month-book"><BookOpen aria-hidden /></span>}
                        </button>
                    );
                })}
            </div>

            <ul className="month-legend">
                {MYSTERY_ORDER.map((mystery) => (
                    <li key={mystery} data-accent={mystery}><span className="month-legend-dot" aria-hidden="true" /><span>{t.short[mystery]}</span> <strong>{daysWith(mystery)}</strong></li>
                ))}
                {days.some((day) => readingDays.has(day)) && (
                    <li className="is-wide"><span className="month-book"><BookOpen aria-hidden /></span><span>{t.readingsRead}</span></li>
                )}
            </ul>

            <GoalLine numbers={numbers} language={language}>
                {isNow && <span>{t.monthLeft(numbers.daysLeft)}</span>}
                {numbers.before > 0 && <span>{month.slice(0, 4) === today.slice(0, 4) ? t.sameMonth(monthName, numbers.before) : `${monthText(addMonths(month, -12), language)}: ${numbers.before}`}</span>}
            </GoalLine>
        </section>
    );
}
