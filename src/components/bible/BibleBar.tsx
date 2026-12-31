import { useEffect } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { killBiblePlayback, pauseBible, resumeBible } from '../../bible/biblePlayer';
import { minutesFor } from '../../bible/readingTime';
import { useBiblePlayer } from '../../bible/useBiblePlayer';
import { useApp } from '../../context/AppContext';
import { IconButton } from '../ui/IconButton';
import '../MiniPlayer.css';
import './BibleBar.css';

const WORDS = {
    en: { player: 'What is being read', open: 'To the words being read', pause: 'Pause', play: 'Go on', close: 'Stop and close', left: 'min left', day: 'Day' },
    es: { player: 'Lo que se está leyendo', open: 'Ir a lo que se está leyendo', pause: 'Pausar', play: 'Seguir', close: 'Detener y cerrar', left: 'min restantes', day: 'Día' },
};

interface BibleBarProps {
    /** In the reader, where it stands below the text. On the page it is in front of the end of it. */
    isInReader?: boolean;
    onOpen: () => void;
}

/** The small bar while the Bible is read aloud: what is read, a pause, and the way to the words. It looks as in the Rosary. */
export function BibleBar({ isInReader = false, onOpen }: BibleBarProps) {
    const { language, speechRate } = useApp();
    const { status, day, chapter, words, wordsLeft } = useBiblePlayer();
    const isShown = status !== 'idle';
    const isPlaying = status === 'playing';
    const t = WORDS[language];

    // The page and the short messages leave room for it
    useEffect(() => {
        if (!isShown || isInReader) return;
        document.documentElement.dataset.miniPlayer = 'shown';
        return () => { delete document.documentElement.dataset.miniPlayer; };
    }, [isShown, isInReader]);

    if (!isShown) return null;
    const title = chapter ?? `${t.day} ${day}`;
    const left = `${minutesFor(wordsLeft, speechRate)} ${t.left}`;
    return (
        <aside className={`bible-bar mini-player is-shown ${isInReader ? 'bible-bar-inside' : ''}`} aria-label={t.player}>
            <button type="button" className="mini-player-open" onClick={onOpen} aria-label={`${t.open}: ${title}, ${left}`}>
                <span className="mini-player-words">
                    <strong>{title}</strong>
                    <small>{chapter ? `${t.day} ${day} · ${left}` : left}</small>
                </span>
            </button>
            <IconButton label={isPlaying ? t.pause : t.play} onClick={isPlaying ? pauseBible : resumeBible}>
                {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : <Play size={22} fill="currentColor" />}
            </IconButton>
            <IconButton label={t.close} onClick={killBiblePlayback}><X size={22} /></IconButton>
            <div className="mini-player-line"><i style={{ transform: `scaleX(${words ? 1 - wordsLeft / words : 0})` }} /></div>
        </aside>
    );
}
