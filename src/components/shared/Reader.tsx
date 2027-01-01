import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDownUp, Pause, Play, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { Sheet } from '../ui/Sheet';
import './Reader.css';

const WORDS = {
    en: { close: 'Close', listen: 'Listen', pause: 'Pause', follow: 'Back to the words being read' },
    es: { close: 'Cerrar', listen: 'Escuchar', pause: 'Pausar', follow: 'Volver a lo que se está leyendo' },
};
const KEYS_THAT_SCROLL = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

interface ReaderProps {
    className: string;
    title: string;
    /** Which text is open. */
    text: string;
    onText: (text: string) => void;
    /** Which text is read aloud now, if it can be opened here, and which part of it: the `data-part` of its words. */
    spoken: string | null;
    part: number | null;
    isPlaying: boolean;
    /** It was opened at the words that are being read. */
    follows: boolean;
    /** Starts, pauses or goes on, from this text. */
    onListen: () => void;
    /** The name of the button. */
    ask: string;
    /** Undefined when the AI companion is off. */
    onAsk?: () => void;
    onClose: () => void;
    /** The bar of the voice. `follow` goes back to the words being read. */
    bar: ((follow: () => void) => ReactNode) | null;
    /** The words. `open` goes to another text. */
    children: (open: (text: string) => void) => ReactNode;
}

/** One text on a quiet page. While it is read aloud, the page goes along until someone scrolls. */
export function Reader({ className, title, text, onText, spoken, part: spokenPart, isPlaying, follows, onListen, ask, onAsk, onClose, bar, children }: ReaderProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const [isFollowing, setIsFollowing] = useState(follows);
    const article = useRef<HTMLElement>(null);

    // The voice goes on to the next text, and the page with it
    useEffect(() => {
        if (isFollowing && spoken && spoken !== text) onText(spoken);
    }, [isFollowing, spoken, text, onText]);

    const part = spoken === text ? spokenPart : null;
    useEffect(() => {
        const words = [...(article.current?.querySelectorAll<HTMLElement>(`[data-part="${part}"]`) ?? [])];
        for (const word of words) word.classList.add('is-said');
        // After the window has gone to the top of a new text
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
    }, [part, text, isFollowing]);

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

    const open = (other: string) => {
        setIsFollowing(other === spoken);
        onText(other);
    };
    const follow = () => setIsFollowing(true);

    return (
        <Sheet
            height="full"
            accent="bible"
            className={className}
            title={title}
            step={text}
            closeLabel={t.close}
            onClose={onClose}
            closeButton={(
                <>
                    {onAsk && <IconButton label={ask} onClick={onAsk}><Sparkles size={22} /></IconButton>}
                    <IconButton label={isPlaying ? t.pause : t.listen} onClick={() => { follow(); onListen(); }}>
                        {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : <Play size={22} fill="currentColor" />}
                    </IconButton>
                    <IconButton label={t.close} onClick={onClose}><X size={24} /></IconButton>
                </>
            )}
            footer={bar && (
                <div className="reader-voice">
                    {!isFollowing && spoken && <Button look="secondary" onClick={follow}><ArrowDownUp size={18} />{t.follow}</Button>}
                    {bar(follow)}
                </div>
            )}
        >
            <article ref={article} className={`reader-text ${className}-text`} lang={language}>{children(open)}</article>
        </Sheet>
    );
}
