import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, CalendarCheck, Flame } from 'lucide-react';
import { ClipPlayer } from '../audio/clipPlayer';
import { useApp } from '../context/AppContext';
import { useDataVersion } from '../data-safety/dataEvents';
import { CLOSING_PICTURE, artworkOf } from '../data/artwork';
import { mysterySets } from '../data/mysteries';
import { completionWords } from '../engine/rosaryScript';
import { useOpenToday, type OpenToday } from '../hooks/useOpenToday';
import { useToday } from '../hooks/useToday';
import { useIntentions } from '../services/intentions';
import type { Language, MysterySetType } from '../types';
import { readRecord, unbrokenRun } from '../utils/prayerRecord';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';
import './CompletionScreen.css';

interface CompletionScreenProps {
    onHome: () => void;
    onJourney: () => void;
    /** To what is still open today. */
    onNext: (next: OpenToday['what']) => void;
    mysteryType: MysterySetType;
    autoPlayAudio?: boolean;
}

/** More intentions than this would push the buttons out of sight. */
const MOST_INTENTIONS = 3;

const TEXT = {
    en: {
        inYear: (count: number, year: string) => `${count === 1 ? 'Rosary' : 'Rosaries'} in ${year}`,
        inARow: 'days in a row',
        inAll: 'Rosaries in all',
        offered: 'Offered for',
        more: (count: number) => `and ${count} more`,
        bible: (day: number) => `Read the Bible · Day ${day}`,
        readings: 'Daily Readings of today',
        sacred: 'Pray Sacred Prayers',
        journey: 'See my journey',
        home: 'Return Home',
    },
    es: {
        inYear: (count: number, year: string) => `${count === 1 ? 'Rosario' : 'Rosarios'} en ${year}`,
        inARow: 'días seguidos',
        inAll: 'Rosarios en total',
        offered: 'Ofrecido por',
        more: (count: number) => `y ${count} más`,
        bible: (day: number) => `Leer la Biblia · Día ${day}`,
        readings: 'Lecturas Diarias de hoy',
        sacred: 'Rezar las Oraciones Sagradas',
        journey: 'Ver mi camino',
        home: 'Volver al Inicio',
    },
};

/** The five mysteries that were prayed, each a small round window on the face in its picture. They light up in turn. */
function PrayedMysteries({ mysteryType, language }: { mysteryType: MysterySetType; language: Language }) {
    const mysteries = mysterySets.find(({ type }) => type === mysteryType)?.mysteries ?? [];
    return (
        <ul className="rosary-complete-mysteries">
            {mysteries.map(({ number, title, imageUrl }, index) => {
                const { window: [left, , right], face = 35 } = artworkOf(imageUrl);
                return (
                    <li key={number} style={{ '--turn': index, '--face': `${(left + right) / 2}% ${face}%` } as CSSProperties}>
                        <img src={typeof imageUrl === 'string' ? imageUrl : imageUrl.sm} alt={title[language]} />
                    </li>
                );
            })}
        </ul>
    );
}

/** The Rosary has been recorded already, before this screen opens. Leaving it at any moment loses nothing. */
export function CompletionScreen({ onHome, onJourney, onNext, mysteryType, autoPlayAudio = false }: CompletionScreenProps) {
    const { language, speechRate, audioEnabled, prayerVoice } = useApp();
    const { title, mystery, blessing, phrase } = completionWords(mysteryType, language);
    const t = TEXT[language];
    const [player] = useState(() => new ClipPlayer('app'));
    useDataVersion(['rosary']);
    const record = readRecord('rosary');
    const today = useToday();
    const year = today.slice(0, 4);
    const thisYear = record.dates.filter((date) => date.startsWith(year) && date <= today).length;
    const total = record.dates.length;
    // The same number as on the Progress page: days in a row, or else all Rosaries
    const run = unbrokenRun(record, today);
    const intentions = useIntentions().filter(({ state }) => state === 'active');
    const next = useOpenToday();

    // Said once, in the voice in which the Rosary was prayed. A change of language does not say it again.
    const sayRef = useRef(autoPlayAudio && audioEnabled ? () => {
        player.setRecorded(prayerVoice === 'recorded');
        player.say(phrase, { language, rate: speechRate, continues: false }, { onEnd: () => player.stop(), onLost: () => player.stop() });
    } : null);
    useEffect(() => {
        sayRef.current?.();
        sayRef.current = null;
    }, []);

    return (
        <main className="rosary-complete" data-accent={mysteryType}>
            <div className="rosary-complete-picture" style={{ '--picture': `url(${CLOSING_PICTURE})` } as CSSProperties} aria-hidden="true" />
            <div className="rosary-complete-body">
                <PrayedMysteries mysteryType={mysteryType} language={language} />

                <h1 className="completion-title">{title}</h1>
                <p className="rosary-complete-set">{mystery}</p>
                <p className="rosary-complete-blessing">{blessing}</p>

                <dl className="rosary-complete-numbers">
                    <div>
                        <dd>{thisYear}</dd>
                        <dt>{t.inYear(thisYear, year)}</dt>
                    </div>
                    {run ? (
                        <div>
                            <dd>{run.days}</dd>
                            <dt>{t.inARow}</dt>
                        </div>
                    ) : total > thisYear && (
                        <div>
                            <dd>{total}</dd>
                            <dt>{t.inAll}</dt>
                        </div>
                    )}
                </dl>

                {intentions.length > 0 && (
                    <section className="rosary-complete-intentions">
                        <h2>{t.offered}</h2>
                        <ul>
                            {intentions.slice(0, MOST_INTENTIONS).map(({ id, text }) => (
                                <li key={id}><Flame size={18} aria-hidden="true" /> <span>{text}</span></li>
                            ))}
                        </ul>
                        {intentions.length > MOST_INTENTIONS && <p>{t.more(intentions.length - MOST_INTENTIONS)}</p>}
                    </section>
                )}

                <div className="rosary-complete-buttons">
                    {next && (
                        <Button wide onClick={() => { player.stop(); onNext(next.what); }}>
                            {next.what === 'sacred' ? <Icon name="pray" size={20} /> : <BookOpen size={20} aria-hidden="true" />}
                            {next.what === 'bible' ? t.bible(next.day) : t[next.what]}
                        </Button>
                    )}
                    <Button look="secondary" wide onClick={onJourney}><CalendarCheck size={20} aria-hidden="true" /> {t.journey}</Button>
                    <Button look={next ? 'quiet' : 'primary'} wide onClick={onHome}><Icon name="home" size={20} /> {t.home}</Button>
                </div>
            </div>
        </main>
    );
}

export default CompletionScreen;
