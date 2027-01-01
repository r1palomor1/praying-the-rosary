import { useEffect } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { minutesFor } from '../../bible/readingTime';
import { useApp } from '../../context/AppContext';
import { IconButton } from '../ui/IconButton';
import '../MiniPlayer.css';
import './ReaderBar.css';

const WORDS = {
    en: { player: 'What is being read', open: 'To the words being read', pause: 'Pause', play: 'Go on', close: 'Stop and close', left: 'min left' },
    es: { player: 'Lo que se está leyendo', open: 'Ir a lo que se está leyendo', pause: 'Pausar', play: 'Seguir', close: 'Detener y cerrar', left: 'min restantes' },
};

interface ReaderBarProps {
    className: string;
    title: string;
    /** Before the time that is left, such as "Day 12". */
    about?: string;
    isPlaying: boolean;
    words: number;
    wordsLeft: number;
    /** In the reader, where it stands below the text. On the page it is in front of the end of it. */
    isInReader?: boolean;
    onOpen: () => void;
    onPause: () => void;
    onGoOn: () => void;
    onStop: () => void;
}

/** The small bar while something is read aloud: what it is, a pause, and the way to the words. It looks as in the Rosary. */
export function ReaderBar({ className, title, about, isPlaying, words, wordsLeft, isInReader = false, onOpen, onPause, onGoOn, onStop }: ReaderBarProps) {
    const { language, speechRate } = useApp();
    const t = WORDS[language];

    // The page and the short messages leave room for it
    useEffect(() => {
        if (isInReader) return;
        document.documentElement.dataset.miniPlayer = 'shown';
        return () => { delete document.documentElement.dataset.miniPlayer; };
    }, [isInReader]);

    const left = `${minutesFor(wordsLeft, speechRate)} ${t.left}`;
    return (
        <aside className={`reader-bar ${className} mini-player is-shown ${isInReader ? 'reader-bar-inside' : ''}`} aria-label={t.player}>
            <button type="button" className="mini-player-open" onClick={onOpen} aria-label={`${t.open}: ${title}, ${left}`}>
                <span className="mini-player-words">
                    <strong>{title}</strong>
                    <small>{about ? `${about} · ${left}` : left}</small>
                </span>
            </button>
            <IconButton label={isPlaying ? t.pause : t.play} onClick={isPlaying ? onPause : onGoOn}>
                {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : <Play size={22} fill="currentColor" />}
            </IconButton>
            <IconButton label={t.close} onClick={onStop}><X size={22} /></IconButton>
            <div className="mini-player-line"><i style={{ transform: `scaleX(${words ? 1 - wordsLeft / words : 0})` }} /></div>
        </aside>
    );
}
