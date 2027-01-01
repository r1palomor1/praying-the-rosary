import { BookOpen, Check } from 'lucide-react';
import { useBibleProgress } from '../../hooks/useBibleProgress';
import type { Language, MysterySetType } from '../../types';
import { PLAN_DAYS } from '../../utils/biblePlanDay';
import { diffDays, parseLocalDate } from '../../utils/dates';
import { lastDays } from '../../utils/prayerRecord';
import { Button } from '../ui/Button';
import { WORDS, dateText } from './words';

interface LastSevenDaysProps {
    mysteries: ReadonlyMap<string, MysterySetType>;
    readingDays: ReadonlySet<string>;
    today: string;
    language: Language;
    onReadBible: () => void;
}

type Mark = { isDone: boolean; accent?: string } | null;

/**
 * The Rosary, the Bible and the Daily Readings side by side. A day of the Bible belongs to the date on which the plan has
 * it, as in the calendar of the Bible, so that its ring fills when it is read later.
 */
export function LastSevenDays({ mysteries, readingDays, today, language, onReadBible }: LastSevenDaysProps) {
    const t = WORDS[language];
    const { bibleStartDate, isDayComplete, missedDays } = useBibleProgress();
    const days = lastDays(today, 7);

    const bibleMark = (date: string): Mark => {
        const day = bibleStartDate ? diffDays(bibleStartDate, date) + 1 : 0;
        return day >= 1 && day <= PLAN_DAYS ? { isDone: isDayComplete(day), accent: 'bible' } : null;
    };
    const rows: { name: string; className?: string; markOf: (date: string) => Mark }[] = [
        { name: t.rosary, markOf: (date) => ({ isDone: mysteries.has(date), accent: mysteries.get(date) }) },
        ...(bibleStartDate ? [{ name: t.bible, markOf: bibleMark }] : []),
        ...(readingDays.size > 0 ? [{ name: t.readings, className: 'is-readings', markOf: (date: string): Mark => ({ isDone: readingDays.has(date) }) }] : []),
    ];

    return (
        <section className="progress-card last-seven">
            <h2 id="last-seven-title">{t.lastSeven}</h2>
            <table aria-labelledby="last-seven-title">
                <thead>
                    <tr>
                        <td />
                        {days.map((date) => (
                            <th key={date} scope="col" className={date === today ? 'is-today' : ''}>
                                <span aria-hidden="true">{t.weekdays[parseLocalDate(date).getDay()]}</span>
                                <span className="progress-spoken">{dateText(date, language, { weekday: 'long', day: 'numeric' })}{date === today && `, ${t.today}`}</span>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ name, className = '', markOf }) => (
                        <tr key={name} className={className}>
                            <th scope="row">{name}</th>
                            {days.map((date) => {
                                const mark = markOf(date);
                                return (
                                    <td key={date}>
                                        {mark && (
                                            <span className={`seven-mark ${mark.isDone ? 'is-done' : 'is-open'} ${date === today ? 'is-today' : ''}`} data-accent={mark.isDone ? mark.accent : undefined}>
                                                {mark.isDone && <Check size={16} strokeWidth={3} aria-hidden="true" />}
                                                <span className="progress-spoken">{mark.isDone ? t.done : t.open}</span>
                                            </span>
                                        )}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            {missedDays.length > 0 && (
                <div className="last-seven-waiting" data-accent="bible">
                    <p>{t.waiting(missedDays.length)}</p>
                    <Button look="secondary" wide onClick={onReadBible}><BookOpen size={20} aria-hidden="true" /> {t.readDay(missedDays[0])}</Button>
                </div>
            )}
        </section>
    );
}
