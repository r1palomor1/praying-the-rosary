import type { Language, MysterySetType } from '../../types';
import { FAITHFUL_WINDOW, faithfulDays, lastDays, runUntil, type PrayerRecord } from '../../utils/prayerRecord';
import { WORDS } from './words';

interface FaithfulDaysProps {
    record: PrayerRecord;
    mysteries: ReadonlyMap<string, MysterySetType>;
    today: string;
    language: Language;
}

const BEADS_IN_A_DECADE = 10;

/** The last 30 days as three decades of beads. A day without a Rosary is an empty ring, and nothing begins again. */
export function FaithfulDays({ record, mysteries, today, language }: FaithfulDaysProps) {
    const t = WORDS[language];
    const days = lastDays(today, FAITHFUL_WINDOW);
    const inARow = runUntil(record, today);
    const total = record.dates.length;
    const first = record.dates[0] ?? today;
    return (
        <section className="progress-card faithful-days">
            <h2>{t.faithful}</h2>
            <p className="faithful-days-count"><strong>{faithfulDays(record, today)}</strong> {t.ofWindow}</p>
            <div aria-hidden="true">
                {[0, 1, 2].map((decade) => (
                    <div key={decade} className="faithful-days-decade">
                        {days.slice(decade * BEADS_IN_A_DECADE, (decade + 1) * BEADS_IN_A_DECADE).map((day) => {
                            const mystery = mysteries.get(day);
                            const look = mystery ? 'is-prayed' : day < first ? 'is-before' : 'is-open';
                            return <span key={day} className={`day-bead ${look} ${day === today ? 'is-today' : ''}`} data-accent={mystery} />;
                        })}
                    </div>
                ))}
            </div>
            <p className="faithful-days-words">
                {inARow > 1 && <strong>{t.inARow(inARow)}</strong>}
                {total > 0 && <span>{t.prayed(total)}</span>}
                {inARow < 2 && !record.days.has(today) && <strong>{total > 0 ? t.nextOne : t.firstOne}</strong>}
            </p>
        </section>
    );
}
