import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useBibleProgress } from '../../hooks/useBibleProgress';
import { choosePlan } from '../../services/bibleJourneys';
import type { Language } from '../../types';
import { BIBLE_PLANS, START_OF_PLAN } from '../../utils/biblePlans';
import { DataWindow } from './DataWindow';
import { biblePlanText } from './biblePlanText';
import { dayText } from './dataText';

/** Which plan says what is read in Bible in a Year. The journey goes on, and what was read stays read. */
export function BiblePlanSettings({ onClose, language }: { onClose: () => void; language: Language }) {
    const t = biblePlanText[language];
    const { plan, bibleStartDate } = useBibleProgress();
    const [failed, setFailed] = useState(false);
    const start = START_OF_PLAN[plan];

    return (
        <DataWindow title={t.title} onClose={onClose} language={language}>
            {failed && <p className="import-notice danger" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{t.full}</span></p>}
            <fieldset className="import-choice">
                <legend>{t.choose}</legend>
                {BIBLE_PLANS.map((one) => (
                    <label key={one} className={`import-card ${plan === one ? 'active' : ''}`}>
                        <input type="radio" name="bible-plan" checked={plan === one} onChange={() => setFailed(!choosePlan(one))} />
                        <span><strong>{t.plans[one].name}</strong>{t.plans[one].about}</span>
                    </label>
                ))}
            </fieldset>
            {start && start !== bibleStartDate && (
                <p className="import-notice warning" role="status">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <span>{bibleStartDate ? t.otherStart(dayText(start, language), dayText(bibleStartDate, language)) : t.noStart(dayText(start, language))}</span>
                </p>
            )}
            <p>{t.both}</p>
        </DataWindow>
    );
}
