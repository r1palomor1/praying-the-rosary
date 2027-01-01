import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useChurchDay } from '../../hooks/useChurchDay';
import { passagesAtAGlance } from '../../services/massReadings';
import type { Language } from '../../types';
import { SEASON_NAMES, seasonAfter, seasonAt } from '../../utils/churchYear';
import { mysteryOfDay } from '../../utils/mysteryOfDay';
import { formatCitation } from '../../utils/textSanitizer';
import { SEASON_COLOUR, VESTMENT_HEX } from '../../utils/vestmentColours';
import { dateText, monthAndDay } from '../progress/words';
import { Button } from '../ui/Button';
import { Vestment } from './Vestment';
import { WORDS } from './words';
import { YearWheel } from './YearWheel';

interface DayViewProps {
    date: string;
    isToday: boolean;
    language: Language;
    onOpenReadings: () => void;
    onOpenRosary: () => void;
}

/** What is read at Mass. Empty until it is known, and for a year without a list. */
function usePassages(date: string, language: Language): string[] {
    const asked = `${date}|${language}`;
    const [found, setFound] = useState<{ asked: string; passages: string[] }>({ asked: '', passages: [] });
    useEffect(() => {
        let isCurrent = true;
        void passagesAtAGlance(date, language).then((passages) => { if (isCurrent) setFound({ asked, passages }); });
        return () => { isCurrent = false; };
    }, [asked, date, language]);
    return found.asked === asked ? found.passages : [];
}

/** One day: what the Church celebrates, where in her year it is, and what belongs to it. */
export function DayView({ date, isToday, language, onOpenReadings, onOpenRosary }: DayViewProps) {
    const t = WORDS[language];
    const day = useChurchDay(date, language);
    const passages = usePassages(date, language);
    const { season, from, to } = seasonAt(date);
    const next = seasonAfter(date);
    const weekday = language === 'es' ? dateText(date, language, { weekday: 'long' }).toLowerCase() : dateText(date, language, { weekday: 'long' });
    const mysteries = <><span className="church-label">{t.rosaryOn(weekday)}</span><span className="church-mysteries">{t.mysteries[mysteryOfDay(date)]}</span></>;

    return (
        <div className="church-day">
            <div className="church-head">
                <p className="church-date">{dateText(date, language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
                {day.title && <h3 className="church-name">{day.title}</h3>}
                {day.about && <p className="church-about">{day.about}</p>}
                {t.rank[day.rank] && <p className="church-rank">{t.rank[day.rank]}</p>}
            </div>

            <div>
                <YearWheel date={date} isToday={isToday} language={language}>
                    <Vestment colour={day.colour} />
                    <strong>{SEASON_NAMES[language][season]}</strong>
                    {t.span(monthAndDay(from, language), monthAndDay(to, language)).map((words) => <span key={words}>{words}</span>)}
                </YearWheel>
                <p className="church-next">
                    {t.next} <b style={{ color: VESTMENT_HEX[SEASON_COLOUR[next.season]] }}>{SEASON_NAMES[language][next.season]}</b>, {t.until(monthAndDay(next.to, language))}
                </p>
                <section className="church-card church-colour">
                    <Vestment colour={day.colour} />
                    <p><b>{t.colour[day.colour]}</b> {t.why[day.colour]}</p>
                </section>
                {day.also && (
                    <section className="church-card">
                        <h4 className="church-label">{isToday ? t.also : t.alsoThen}</h4>
                        <ul className="church-also">
                            {day.also.map(({ title, about }) => <li key={title}><b>{title}</b>{about && <small>{about}</small>}</li>)}
                        </ul>
                    </section>
                )}
            </div>

            <div>
                <section className="church-card">
                    <h4 className="church-label">{t.what}</h4>
                    <p>{t.season[season].what}</p>
                    <hr />
                    <h4 className="church-label">{t.how}</h4>
                    <p>{t.season[season].how}</p>
                </section>
                {passages.length > 0 && (
                    <section className="church-card">
                        <h4 className="church-label">{isToday ? t.mass : t.massThen}</h4>
                        <p className="church-passages">
                            {passages.map((passage, index) => <span key={index}>{formatCitation(passage, language)}{index < passages.length - 1 && ' · '}</span>)}
                        </p>
                        {isToday && <Button look="quiet" className="church-open" onClick={onOpenReadings}>{t.openReadings}<ChevronRight size={20} /></Button>}
                    </section>
                )}
                {isToday
                    ? <button type="button" className="church-card church-rosary" onClick={onOpenRosary}><span>{mysteries}</span><ChevronRight size={22} /></button>
                    : <section className="church-card church-rosary"><span>{mysteries}</span></section>}
            </div>
        </div>
    );
}
