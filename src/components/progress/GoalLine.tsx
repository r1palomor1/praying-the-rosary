import type { ReactNode } from 'react';
import type { Language } from '../../types';
import type { PeriodNumbers } from '../../utils/prayerRecord';
import { WORDS, rosaries } from './words';

interface GoalLineProps {
    numbers: PeriodNumbers;
    language: Language;
    /** What else is known, two in a line. */
    children: ReactNode;
}

/** How many Rosaries, and how far the goal is. */
export function GoalLine({ numbers: { total, goal, goalDays, percent }, language, children }: GoalLineProps) {
    return (
        <div className="goal-line">
            <p className="goal-line-total">
                <strong>{rosaries(total, language)}</strong>
                {goal > 0 && <span>{WORDS[language].goal(goalDays, goal, percent)}</span>}
            </p>
            {goal > 0 && <div className="goal-line-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>}
            <div className="goal-line-more">{children}</div>
        </div>
    );
}
