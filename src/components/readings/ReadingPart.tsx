import { Check, Pause, Play } from 'lucide-react';
import { minutesFor, countWords } from '../../bible/readingTime';
import { useApp } from '../../context/AppContext';
import { REFLECTION_ID, splitCitation, type Part } from '../../readings/parts';
import { beginningOf } from '../../readings/textOfReading';
import { hasWords } from '../../utils/bibleReadings';
import { formatCitation } from '../../utils/textSanitizer';
import { MissingText } from '../shared/MissingText';
import { IconButton } from '../ui/IconButton';
import { cardId } from './showCard';
import './ReadingPart.css';

const WORDS = {
    en: { isRead: 'Read', read: 'read', open: 'Read', listen: 'Listen', pause: 'Pause', reflect: 'To reflect on', missing: 'This text could not be loaded. You can also read it in your own Bible.' },
    es: { isRead: 'Leído', read: 'leído', open: 'Leer', listen: 'Escuchar', pause: 'Pausar', reflect: 'Para meditar', missing: 'Este texto no se pudo cargar. También puedes leerlo en tu propia Biblia.' },
};

interface ReadingPartProps {
    part: Part;
    isRead: boolean;
    /** It is the one that is read aloud, also while that is paused. */
    isSpoken: boolean;
    isPlaying: boolean;
    onListen: () => void;
    onOpen: () => void;
    onRetry: () => void;
    isLoadingAgain: boolean;
}

/** One part of the day: where it is from, its first words, and the way to the text. */
export function ReadingPart({ part, isRead, isSpoken, isPlaying, onListen, onOpen, onRetry, isLoadingAgain }: ReadingPartProps) {
    const { language, speechRate } = useApp();
    const t = WORDS[language];
    const { title, citation, text, isGospel } = part;
    const [book, place] = citation ? splitCitation(formatCitation(citation, language)) : [title, ''];
    const label = part.id === REFLECTION_ID ? t.reflect : title;
    const isHere = isSpoken && isPlaying;

    return (
        <section id={cardId(part.id)} className={`readings-part ${isSpoken ? 'is-spoken' : ''} ${isGospel ? 'is-gospel' : ''}`} aria-label={title}>
            <header className="readings-part-top">
                <h2 className="readings-part-title">{label}</h2>
                {isRead
                    ? <span className="readings-part-done"><Check size={16} aria-hidden="true" />{t.isRead}</span>
                    : hasWords(text) && <span className="readings-part-time">{minutesFor(countWords(text), speechRate)} min</span>}
            </header>
            {hasWords(text) ? (
                <>
                    <p className="readings-part-book">{book}</p>
                    <p className="readings-part-beginning">{beginningOf(text)}</p>
                    <div className="readings-part-row">
                        <button type="button" className="readings-part-open" onClick={onOpen} aria-label={`${t.open}: ${title}${citation ? `, ${book} ${place}` : ''}${isRead ? `, ${t.read}` : ''}`}>
                            {place || t.open}
                        </button>
                        <IconButton className="readings-part-listen" label={`${isHere ? t.pause : t.listen}: ${title}`} onClick={onListen}>
                            {isHere ? <Pause size={20} fill="currentColor" strokeWidth={1.5} /> : <Play size={20} fill="currentColor" />}
                        </IconButton>
                    </div>
                </>
            ) : <MissingText name={`${book} ${place}`.trim()} message={t.missing} isLoading={isLoadingAgain} onRetry={onRetry} />}
        </section>
    );
}
