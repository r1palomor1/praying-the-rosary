import { Check, Pause, Play } from 'lucide-react';
import { booksOf, chapterLabel, wordsOf } from '../../bible/dayView';
import { minutesFor } from '../../bible/readingTime';
import { useApp } from '../../context/AppContext';
import { chaptersOf, nameOfReading, type BibleReading } from '../../utils/bibleReadings';
import { MissingText } from '../shared/MissingText';
import { IconButton } from '../ui/IconButton';
import './ReadingCard.css';

const WORDS = {
    en: { read: 'read', isRead: 'Read', open: 'Read', listen: 'Listen', pause: 'Pause', missing: 'This text could not be loaded. You can also read it in your own Bible.' },
    es: { read: 'leído', isRead: 'Leído', open: 'Leer', listen: 'Escuchar', pause: 'Pausar', missing: 'Este texto no se pudo cargar. También puedes leerlo en tu propia Biblia.' },
};

interface ReadingCardProps {
    reading: BibleReading;
    isRead: (chapter: string) => boolean;
    /** The chapter that is being read aloud, if it is one of this reading. */
    spoken: string | null;
    isPlaying: boolean;
    onListen: () => void;
    onOpen: (chapter: string) => void;
    onRetry: () => void;
    isLoadingAgain: boolean;
}

/** One reading of the day: its book in large letters, and a button for each chapter that opens it. */
export function ReadingCard({ reading, isRead, spoken, isPlaying, onListen, onOpen, onRetry, isLoadingAgain }: ReadingCardProps) {
    const { language, speechRate } = useApp();
    const t = WORDS[language];
    const chapters = chaptersOf(reading);
    const books = booksOf(chapters);
    const isAllRead = chapters.length > 0 && chapters.every(({ title }) => isRead(title));
    const name = books.map(({ book }) => book).join(', ');
    const isHere = isPlaying && spoken !== null;

    return (
        <section className={`bible-reading ${spoken ? 'is-spoken' : ''}`} aria-label={reading.title}>
            <header className="bible-reading-top">
                <h2 className="bible-reading-title">{reading.title}</h2>
                {isAllRead
                    ? <span className="bible-reading-done"><Check size={16} aria-hidden="true" />{t.isRead}</span>
                    : chapters.length > 0 && <span className="bible-reading-time">{minutesFor(wordsOf([reading]), speechRate)} min</span>}
            </header>
            {reading.status === 'failed' ? (
                <MissingText name={nameOfReading(reading.citation, language)} message={t.missing} isLoading={isLoadingAgain} onRetry={onRetry} />
            ) : (
                <div className="bible-reading-row">
                    <div className="bible-reading-books">
                        {books.map(({ book, chapters }) => (
                            <div key={chapters[0].title}>
                                <p className="bible-reading-book">{book}</p>
                                <div className="bible-chapters">
                                    {chapters.map(({ title }) => (
                                        <button
                                            key={title}
                                            type="button"
                                            className={`bible-chapter ${title === spoken ? 'is-spoken' : ''}`}
                                            onClick={() => onOpen(title)}
                                            aria-label={`${t.open}: ${title}${isRead(title) ? `, ${t.read}` : ''}`}
                                        >
                                            {isRead(title) && <Check size={16} aria-hidden="true" />}
                                            {chapterLabel(title, language)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                    <IconButton className="bible-reading-listen" label={`${isHere ? t.pause : t.listen}: ${name}`} onClick={onListen}>
                        {isHere ? <Pause size={20} fill="currentColor" strokeWidth={1.5} /> : <Play size={20} fill="currentColor" />}
                    </IconButton>
                </div>
            )}
        </section>
    );
}
