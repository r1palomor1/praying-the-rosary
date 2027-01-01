import { ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChurchDay } from '../services/churchCalendar';
import { parseLocalDate } from '../utils/dates';
import { VESTMENT_HEX } from '../utils/vestmentColours';
import { Vestment } from './church/Vestment';
import { WORDS, seasonOnHome } from './church/words';
import { Icon } from './ui/Icon';
import './LiturgicalCard.css';

interface LiturgicalCardProps {
    /** `YYYY-MM-DD` */
    date: string;
    day: ChurchDay;
    onOpen: () => void;
}

/** The day of the Church, at the top of Home. */
export function LiturgicalCard({ date, day, onOpen }: LiturgicalCardProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const color = VESTMENT_HEX[day.colour];
    const line = (to: 'left' | 'right') => <div className="divider-line" style={{ background: `linear-gradient(to ${to}, transparent, ${color})` }} />;

    return (
        <div className="liturgical-container">
            <div className="liturgical-season-large" style={{ color }}>{seasonOnHome(day.season, language)}</div>
            <div className="church-divider">
                {line('right')}
                <Icon name="church" className="divider-icon" color={color} />
                {line('left')}
            </div>
            <div className="liturgical-date-simple">
                {parseLocalDate(date).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>
            <div className="liturgical-feast-name" style={{ color }}>{day.title}</div>
            <div className="church-divider is-below">
                {line('right')}
                <button type="button" className="liturgical-open" aria-haspopup="dialog" onClick={onOpen}>
                    <Vestment colour={day.colour} />
                    {t.colour[day.colour]} · {t.title}
                    <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
                </button>
                {line('left')}
            </div>
        </div>
    );
}
