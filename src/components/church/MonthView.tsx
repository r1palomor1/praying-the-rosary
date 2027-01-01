import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useCalendarYear } from '../../hooks/useChurchDay';
import { FIRST_YEAR, LAST_YEAR, knownChurchDay, type Celebration, type ChurchDay } from '../../services/churchCalendar';
import type { Language } from '../../types';
import { SEASON_NAMES, seasonsAround } from '../../utils/churchYear';
import type { Vestment } from '../../utils/churchYear';
import { parseLocalDate } from '../../utils/dates';
import { addMonths, lastDayOf } from '../../utils/prayerRecord';
import { SEASON_COLOUR, VESTMENT_HEX } from '../../utils/vestmentColours';
import { dateText, monthAndDay, monthText } from '../progress/words';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { WORDS } from './words';

interface MonthViewProps {
    /** `YYYY-MM` */
    month: string;
    today: string;
    language: Language;
    /** The saints are in the list too. */
    withSaints: boolean;
    onSaints: (isShown: boolean) => void;
    onMonth: (month: string) => void;
    onDay: (date: string) => void;
}

const ORDER: readonly Vestment[] = ['white', 'green', 'violet', 'rose', 'red'];
const isSunday = (date: string) => parseLocalDate(date).getDay() === 0;
const isFeast = ({ rank }: Celebration) => !['sunday', 'memorial', 'optional', 'weekday'].includes(rank);
const inColour = (colour: Vestment) => ({ '--vestment': VESTMENT_HEX[colour] }) as CSSProperties;

interface Row {
    date: string;
    celebration: Celebration;
    isBright: boolean;
    about: string;
}

/** A month in the colours of the Church, with its seasons and its feasts. */
export function MonthView({ month, today, language, withSaints, onSaints, onMonth, onDay }: MonthViewProps) {
    const t = WORDS[language];
    useCalendarYear(Number(month.slice(0, 4)), language);
    const days = Array.from({ length: Number(lastDayOf(month).slice(8)) }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
        .map((date) => ({ date, day: knownChurchDay(date, language) }));
    const monthName = dateText(days[0].date, language, { month: 'long' });
    const inSentence = language === 'es' ? monthName.toLowerCase() : monthName;
    const isBright = (date: string, day: ChurchDay) => isSunday(date) || isFeast(day);

    const first = days[0].date;
    const last = days[days.length - 1].date;
    // In November the year of the Church ends, and the next one begins
    const seasons = [...new Map([...seasonsAround(first), ...seasonsAround(last)].map((season) => [season.from, season])).values()]
        .filter(({ from, to }) => to >= first && from <= last);

    const weekdayOf = (date: string) => dateText(date, language, { weekday: 'long' });
    const feasts: Row[] = days.filter(({ day }) => isFeast(day))
        .map(({ date, day }) => ({ date, celebration: day, isBright: true, about: [weekdayOf(date), t.rankName[day.rank]].filter(Boolean).join(' · ') }));
    const saints: Row[] = days.flatMap(({ date, day }) => [day, ...(day.also ?? [])]
        .filter((celebration) => celebration.title && (celebration.rank === 'memorial' || celebration.rank === 'optional'))
        .map((celebration) => ({ date, celebration, isBright: false, about: [weekdayOf(date), celebration.about].filter(Boolean).join(' · ') })));

    const list = (title: string, rows: Row[]) => (
        <section className="church-list">
            <h4 className="church-label">{title}</h4>
            {rows.map(({ date, celebration, isBright, about }) => (
                <button key={`${date}${celebration.title}`} type="button" className="church-row" onClick={() => onDay(date)}>
                    <span className={`church-tile ${isBright ? 'is-bright' : ''}`} style={inColour(celebration.colour)}>{Number(date.slice(8))}</span>
                    <span className="church-row-words"><b>{celebration.title}</b><small>{about}</small></span>
                    <ChevronRight size={20} aria-hidden="true" />
                </button>
            ))}
        </section>
    );

    return (
        <div className="church-month">
            <div className="church-month-calendar">
                <div className="church-month-head">
                    <IconButton label={t.previousMonth} disabled={month <= `${FIRST_YEAR}-01`} onClick={() => onMonth(addMonths(month, -1))}><ChevronLeft size={22} /></IconButton>
                    <h3 aria-live="polite">{monthText(month, language)}</h3>
                    <IconButton label={t.nextMonth} disabled={month >= `${LAST_YEAR}-12`} onClick={() => onMonth(addMonths(month, 1))}><ChevronRight size={22} /></IconButton>
                </div>
                <div className="church-tiles">
                    {t.weekdays.map((name, index) => <span key={index} className="church-weekday" aria-hidden="true">{name}</span>)}
                    {days.map(({ date, day }, index) => (
                        <button
                            key={date}
                            type="button"
                            className={`church-tile ${isBright(date, day) ? 'is-bright' : ''} ${date === today ? 'is-today' : ''}`}
                            style={{ ...inColour(day.colour), ...(index === 0 && { gridColumnStart: parseLocalDate(date).getDay() + 1 }) }}
                            aria-label={[dateText(date, language, { weekday: 'long', month: 'long', day: 'numeric' }), day.title, t.colour[day.colour]].filter(Boolean).join(', ')}
                            aria-current={date === today ? 'date' : undefined}
                            onClick={() => onDay(date)}
                        >
                            {index + 1}
                        </button>
                    ))}
                </div>
                <ul className="church-legend">
                    {ORDER.filter((colour) => days.some(({ day }) => day.colour === colour)).map((colour) => (
                        <li key={colour}><span style={inColour(colour)} aria-hidden="true" />{t.colour[colour]}</li>
                    ))}
                </ul>
                <p className="church-bright">{t.bright}</p>
            </div>

            <div>
                <ul className="church-card church-seasons">
                    {seasons.map(({ season, from, to }) => (
                        <li key={from} style={inColour(SEASON_COLOUR[season])}><b>{SEASON_NAMES[language][season]}</b> {t.until(monthAndDay(to, language))}</li>
                    ))}
                </ul>
                {feasts.length > 0 && list(t.feastsIn(inSentence), feasts)}
                {withSaints && saints.length > 0 && list(t.saintsIn(inSentence), saints)}
                {saints.length > 0 && <Button look="quiet" wide aria-expanded={withSaints} onClick={() => onSaints(!withSaints)}>{withSaints ? t.hideSaints : t.showSaints}</Button>}
            </div>
        </div>
    );
}
