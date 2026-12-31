import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowDownUp, Check, Pause, Play, Sparkles, X } from 'lucide-react';
import { useBiblePlayer } from '../../bible/useBiblePlayer';
import { layOut, type Piece } from '../../bible/verses';
import { useApp } from '../../context/AppContext';
import type { ChapterText } from '../../utils/bibleReadings';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { Sheet } from '../ui/Sheet';
import { BibleBar } from './BibleBar';
import './BibleReader.css';

const WORDS = {
    en: { close: 'Close', listen: 'Listen', pause: 'Pause', ask: 'Ask AI about this chapter', readOn: 'Read, on to', read: 'Mark as Read', on: 'On to', done: 'Read', follow: 'Back to the words being read' },
    es: { close: 'Cerrar', listen: 'Escuchar', pause: 'Pausar', ask: 'Preguntar a la IA sobre este capítulo', readOn: 'Leído, seguir con', read: 'Marcar como leído', on: 'Seguir con', done: 'Leído', follow: 'Volver a lo que se está leyendo' },
};

function Pieces({ pieces, withoutFirstNumber }: { pieces: readonly Piece[]; withoutFirstNumber: boolean }) {
    return pieces.map(({ text, part, verse }, index) => (
        <span key={index} data-part={part}>{verse && !(withoutFirstNumber && index === 0) && <sup>{verse}</sup>}{text}</span>
    ));
}

/** The words of a chapter as in a printed Bible: small numbers, the lines of a poem, and a large first letter. */
const Words = memo(function Words({ paragraphs }: Pick<ChapterText, 'paragraphs'>) {
    const page = useMemo(() => layOut(paragraphs), [paragraphs]);
    const first = page.findIndex(({ kind }) => kind !== 'heading');
    return page.map(({ kind, lines }, index) => {
        if (kind === 'heading') return <h3 key={index} className="bible-reader-heading">{lines.map(({ pieces }) => pieces[0].text).join(' ')}</h3>;
        if (kind === 'poetry') return (
            <p key={index} className="bible-reader-poem">
                {lines.map(({ indent, pieces }, line) => (
                    <span key={line} className="bible-reader-line" style={{ '--indent': indent } as CSSProperties}><Pieces pieces={pieces} withoutFirstNumber={false} /></span>
                ))}
            </p>
        );
        const hasInitial = index === first && lines[0]?.pieces[0].verse === '1';
        return <p key={index} className={`bible-reader-prose ${hasInitial ? 'has-initial' : ''}`}><Pieces pieces={lines.flatMap(({ pieces }) => pieces)} withoutFirstNumber={hasInitial} /></p>;
    });
});

const KEYS_THAT_SCROLL = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

interface BibleReaderProps {
    day: number;
    /** All chapters of the day, in their order. */
    chapters: readonly ChapterText[];
    /** The one that is open. */
    title: string;
    onChapter: (title: string) => void;
    /** It was opened at the words that are being read. */
    follows: boolean;
    isRead: (chapter: string) => boolean;
    onRead: (chapter: string) => void;
    /** Starts, pauses or goes on, from this chapter. */
    onListen: () => void;
    /** Undefined when the AI companion is off. */
    onAsk?: () => void;
    onClose: () => void;
}

/** One chapter on a quiet page. While it is read aloud, the page goes along until someone scrolls. */
export function BibleReader({ day, chapters, title, onChapter, follows, isRead, onRead, onListen, onAsk, onClose }: BibleReaderProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const voice = useBiblePlayer();
    const isVoiceHere = voice.status !== 'idle' && voice.day === day;
    const isPlaying = voice.status === 'playing' && voice.day === day;
    const [isFollowing, setIsFollowing] = useState(follows);
    const article = useRef<HTMLElement>(null);
    const at = chapters.findIndex((one) => one.title === title);
    const chapter = chapters[at];
    const next = chapters.slice(at + 1).find((one) => !isRead(one.title)) ?? chapters.find((one) => one.title !== title && !isRead(one.title));

    // The voice goes on to the next chapter, and the page with it
    const spoken = isVoiceHere ? voice.chapter : null;
    useEffect(() => {
        if (isFollowing && spoken && spoken !== title) onChapter(spoken);
    }, [isFollowing, spoken, title, onChapter]);

    const part = spoken === title ? voice.part : null;
    useEffect(() => {
        const words = [...(article.current?.querySelectorAll<HTMLElement>(`[data-part="${part}"]`) ?? [])];
        for (const word of words) word.classList.add('is-said');
        // After the window has gone to the top of a new chapter
        const frame = requestAnimationFrame(() => {
            const body = article.current?.closest('.ui-window-body');
            if (!isFollowing || words.length === 0 || !body) return;
            const { top, height } = body.getBoundingClientRect();
            const [first, last] = [words[0].getBoundingClientRect().top - top, words.at(-1)!.getBoundingClientRect().bottom - top];
            if (first >= height * 0.08 && last <= height * 0.72) return;
            const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            body.scrollTo({ top: body.scrollTop + first - height * 0.25, behavior: isCalm ? 'auto' : 'smooth' });
        });
        return () => {
            cancelAnimationFrame(frame);
            for (const word of words) word.classList.remove('is-said');
        };
    }, [part, title, isFollowing]);

    // Whoever scrolls wants to read somewhere else
    useEffect(() => {
        const body = article.current?.closest<HTMLElement>('.ui-window-body');
        if (!body) return;
        const leave = () => setIsFollowing(false);
        const onKey = ({ key }: KeyboardEvent) => { if (KEYS_THAT_SCROLL.includes(key)) leave(); };
        // On the scroll bar itself
        const onPress = ({ target }: Event) => { if (target === body) leave(); };
        body.addEventListener('wheel', leave, { passive: true });
        body.addEventListener('touchmove', leave, { passive: true });
        body.addEventListener('pointerdown', onPress);
        body.addEventListener('keydown', onKey);
        return () => {
            body.removeEventListener('wheel', leave);
            body.removeEventListener('touchmove', leave);
            body.removeEventListener('pointerdown', onPress);
            body.removeEventListener('keydown', onKey);
        };
    }, []);

    const open = (one: string) => {
        setIsFollowing(one === spoken);
        onChapter(one);
    };
    const handleEnd = () => {
        onRead(title);
        if (next) open(next.title);
        else onClose();
    };
    const handleListen = () => {
        setIsFollowing(true);
        onListen();
    };

    if (!chapter) return null;
    return (
        <Sheet
            height="full"
            accent="bible"
            className="bible-reader"
            title={title}
            step={title}
            closeLabel={t.close}
            onClose={onClose}
            closeButton={(
                <>
                    {onAsk && <IconButton label={t.ask} onClick={onAsk}><Sparkles size={22} /></IconButton>}
                    <IconButton label={isPlaying ? t.pause : t.listen} onClick={handleListen}>
                        {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : <Play size={22} fill="currentColor" />}
                    </IconButton>
                    <IconButton label={t.close} onClick={onClose}><X size={24} /></IconButton>
                </>
            )}
            footer={isVoiceHere && (
                <div className="bible-reader-voice">
                    {!isFollowing && spoken && <Button look="secondary" onClick={() => setIsFollowing(true)}><ArrowDownUp size={18} />{t.follow}</Button>}
                    <BibleBar isInReader onOpen={() => setIsFollowing(true)} />
                </div>
            )}
        >
            <article ref={article} className="bible-reader-text" lang={language}>
                <Words paragraphs={chapter.paragraphs} />
                <div className="bible-reader-end">
                    <Button onClick={handleEnd}>
                        <Check size={18} />
                        {isRead(title) ? (next ? `${t.on} ${next.title}` : t.done) : next ? `${t.readOn} ${next.title}` : t.read}
                    </Button>
                </div>
            </article>
        </Sheet>
    );
}
