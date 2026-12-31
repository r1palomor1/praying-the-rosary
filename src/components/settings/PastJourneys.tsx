import { useState } from 'react';
import { AlertTriangle, Archive } from 'lucide-react';
import type { BibleJourney } from '../../data-safety/bibleJourney';
import { useDataVersion } from '../../data-safety/dataEvents';
import { currentJourney, makeCurrentJourney, pastJourneys } from '../../services/bibleJourneys';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { DataWindow } from './DataWindow';
import { biblePlanName } from './biblePlanText';
import { journeyText, momentText, type Language } from './dataText';

const text = {
    en: {
        title: 'Past journeys',
        intro: 'Bible in a Year journeys you put aside. You can continue any of them.',
        empty: 'There are no past journeys yet. When you switch to another Bible journey, the one you leave is kept here.',
        now: 'Your Bible journey now', keptSince: 'Kept here since',
        use: 'Make this my current journey', confirm: 'Tap again to switch',
        whatHappens: 'Your current journey moves to this list, and you can switch back at any time.',
        full: "There is not enough room in this app's storage. Nothing was changed.",
    },
    es: {
        title: 'Recorridos anteriores',
        intro: 'Recorridos de la Biblia en un Año que dejaste a un lado. Puedes continuar cualquiera de ellos.',
        empty: 'Todavía no hay recorridos anteriores. Cuando cambies a otro recorrido bíblico, el que dejas se conserva aquí.',
        now: 'Tu recorrido bíblico ahora', keptSince: 'Aquí desde el',
        use: 'Usar como mi recorrido actual', confirm: 'Toca otra vez para cambiar',
        whatHappens: 'Tu recorrido actual pasa a esta lista, y puedes volver a él cuando quieras.',
        full: 'No hay suficiente espacio en el almacenamiento de esta app. No se cambió nada.',
    },
};

const summary = (journey: BibleJourney, language: Language) =>
    journeyText({ startDate: journey.start_date, days: journey.completed_days.length }, language) + (journey.plan ? ` · ${biblePlanName(journey.plan, language)}` : '');

export function PastJourneys({ onClose, language }: { onClose: () => void; language: Language }) {
    useDataVersion(['bible']);
    const [confirming, setConfirming] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    const t = text[language];
    const journeys = pastJourneys();

    return (
        <DataWindow title={t.title} onClose={onClose} language={language}>
            {failed && <p className="import-notice danger" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{t.full}</span></p>}
            <p className="import-notice" role="status"><span>{t.now}: <strong>{summary(currentJourney(), language)}</strong></span></p>
            {journeys.length > 0 ? <p className="import-file-date">{t.intro}</p> : <EmptyState icon={<Archive size={28} aria-hidden="true" />}>{t.empty}</EmptyState>}
            <ul className="data-list">
                {journeys.map((journey) => {
                    const asked = confirming === journey.start_date;
                    return (
                        <li key={journey.start_date}>
                            <strong>{summary(journey, language)}</strong>
                            {journey.archived_at && <small>{t.keptSince} {momentText(journey.archived_at, language)}</small>}
                            {asked && <small>{t.whatHappens}</small>}
                            <Button
                                wide look={asked ? 'primary' : 'secondary'}
                                onClick={() => {
                                    setConfirming(asked ? null : journey.start_date);
                                    if (asked) setFailed(!makeCurrentJourney(journey));
                                }}
                            >
                                {asked ? t.confirm : t.use}
                            </Button>
                        </li>
                    );
                })}
            </ul>
        </DataWindow>
    );
}
