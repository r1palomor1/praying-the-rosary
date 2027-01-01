import type { Language, MysterySetType } from '../../types';
import { FAITHFUL_WINDOW, faithfulDays, lastDays, runUntil, unbrokenRun, type PrayerRecord } from '../../utils/prayerRecord';
import { WORDS, longDate, monthAndDay } from './words';

interface LastThirtyDaysProps {
    record: PrayerRecord;
    mysteries: ReadonlyMap<string, MysterySetType>;
    today: string;
    language: Language;
}

const BEADS_IN_A_DECADE = 10;

/**
 * The last 30 days as three decades of beads. Their dates stand above them, because they are not the month of the calendar.
 * A day without a Rosary is an empty ring, and nothing begins again.
 */
export function LastThirtyDays({ record, mysteries, today, language }: LastThirtyDaysProps) {
    const t = WORDS[language];
    const days = lastDays(today, FAITHFUL_WINDOW);
    const run = unbrokenRun(record, today);
    const faithful = faithfulDays(record, today);
    const total = record.dates.length;
    const first = record.dates[0] ?? today;
    const isTodayTheNext = !record.days.has(today) && runUntil(record, today) < 2;
    return (
        <section className="progress-card last-thirty">
            <h2>{t.lastThirty}</h2>
            <p className="last-thirty-dates">{monthAndDay(days[0], language)} – {monthAndDay(today, language)}</p>
            <div aria-hidden="true">
                {[0, 1, 2].map((decade) => (
                    <div key={decade} className="last-thirty-decade">
                        {days.slice(decade * BEADS_IN_A_DECADE, (decade + 1) * BEADS_IN_A_DECADE).map((day) => {
                            const mystery = mysteries.get(day);
                            const look = mystery ? 'is-prayed' : day < first ? 'is-before' : 'is-open';
                            return <span key={day} className={`day-bead ${look} ${day === today ? 'is-today' : ''}`} data-accent={mystery} />;
                        })}
                    </div>
                ))}
            </div>
            <p className="last-thirty-words">
                {run && <strong>{t.inARow(run.days, longDate(run.since, language))}</strong>}
                {!run && faithful > 1 && <strong>{t.prayedOn(faithful)}</strong>}
                {!run && total > 0 && <span>{t.prayed(total)}</span>}
                {isTodayTheNext && <strong>{total > 0 ? t.nextOne : t.firstOne}</strong>}
            </p>
        </section>
    );
}
