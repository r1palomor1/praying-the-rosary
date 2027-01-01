import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language, MysterySetType } from '../../types';
import { parseLocalDate } from '../../utils/dates';
import { lastDayOf, yearBefore, yearNumbers, type PrayerRecord } from '../../utils/prayerRecord';
import { IconButton } from '../ui/IconButton';
import { GoalLine } from './GoalLine';
import { WORDS, dateText, monthText, rosaries } from './words';

interface YearCardProps {
    /** `YYYY-MM`: the month that is shown above. Its year is the one that is shown here. */
    month: string;
    record: PrayerRecord;
    mysteries: ReadonlyMap<string, MysterySetType>;
    today: string;
    language: Language;
    onMonth: (month: string) => void;
    /** A small month was pressed, and it is to be shown above. */
    onOpenMonth: (month: string) => void;
}

/** A whole year at a glance: twelve small months in the colours of the mysteries. */
export function YearCard({ month, record, mysteries, today, language, onMonth, onOpenMonth }: YearCardProps) {
    const t = WORDS[language];
    const year = Number(month.slice(0, 4));
    const thisYear = Number(today.slice(0, 4));
    const firstYear = Number((record.dates[0] ?? today).slice(0, 4));
    const numbers = yearNumbers(record, year, today);
    const isNow = year === thisYear;
    const goTo = (other: number) => onMonth(other === thisYear ? today.slice(0, 7) : `${other}-12`);

    return (
        <section className="progress-card year-card">
            <div className="progress-card-header">
                <IconButton label={t.previousYear} disabled={year <= firstYear} onClick={() => goTo(year - 1)}><ChevronLeft size={22} /></IconButton>
                <h2 aria-live="polite">{t.year} {year}</h2>
                <IconButton label={t.nextYear} disabled={year >= thisYear} onClick={() => goTo(year + 1)}><ChevronRight size={22} /></IconButton>
            </div>

            <div className="year-months">
                {Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).map((one) => {
                    const days = Array.from({ length: Number(lastDayOf(one).slice(8)) }, (_, index) => `${one}-${String(index + 1).padStart(2, '0')}`);
                    const count = record.dates.filter((date) => date.startsWith(one) && date <= today).length;
                    return (
                        <button
                            key={one}
                            type="button"
                            className="year-month"
                            disabled={one > today.slice(0, 7)}
                            aria-current={one === month ? 'true' : undefined}
                            aria-label={`${monthText(one, language)}, ${rosaries(count, language)}`}
                            onClick={() => onOpenMonth(one)}
                        >
                            <span className="year-month-name">{dateText(days[0], language, { month: 'short' }).replace('.', '')}</span>
                            <span className="year-month-days">
                                {days.map((day, index) => (
                                    <span
                                        key={day}
                                        className={`year-day ${mysteries.has(day) ? 'is-prayed' : day > today ? 'is-later' : 'is-open'}`}
                                        data-accent={mysteries.get(day)}
                                        style={index === 0 ? { gridColumnStart: parseLocalDate(day).getDay() + 1 } : undefined}
                                    />
                                ))}
                            </span>
                        </button>
                    );
                })}
            </div>

            <GoalLine numbers={numbers} language={language}>
                {isNow && <span>{t.yearLeft(numbers.daysLeft)}</span>}
                {numbers.longest > 0 && <span>{t.longest(numbers.longest)}</span>}
                {isNow && numbers.beforeUntilNow > 0 && numbers.beforeUntilNow < numbers.before && <span>{t.untilDay(new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'long' }).format(parseLocalDate(yearBefore(today))), numbers.beforeUntilNow)}</span>}
                {numbers.before > 0 && <span>{t.wholeYear(year - 1, numbers.before)}</span>}
                {numbers.isFirst && numbers.total > 0 && <span>{t.firstYear}</span>}
            </GoalLine>
        </section>
    );
}
