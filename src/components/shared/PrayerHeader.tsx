import { useRef } from 'react';
import { ChevronLeft, SlidersHorizontal } from 'lucide-react';
import { useResting } from '../../hooks/useResting';
import type { Language } from '../../types';
import { IconButton } from '../ui/IconButton';
import './PrayerHeader.css';

interface PrayerHeaderProps {
    /** The mystery, or the set of mysteries. */
    title: string;
    /** "1st Glorious Mystery" */
    place: string;
    /** In percent. */
    progress: number;
    language: Language;
    /** The voice prays and no window is open. */
    mayRest: boolean;
    onBack: () => void;
    onOptions: () => void;
}

const WORDS = {
    en: { back: 'Back', options: 'Prayer options' },
    es: { back: 'Volver', options: 'Opciones de oración' },
};

/** Where the prayer is, the way back, and the options. After a while it steps back, until something is touched. */
export function PrayerHeader({ title, place, progress, language, mayRest, onBack, onOptions }: PrayerHeaderProps) {
    const t = WORDS[language];
    const header = useRef<HTMLElement>(null);
    const { isResting } = useResting(mayRest, header);
    return (
        <header ref={header} className={`prayer-header ${isResting ? 'is-resting' : ''}`}>
            <IconButton label={t.back} onClick={onBack}><ChevronLeft size={24} /></IconButton>
            <div className="prayer-header-place">
                <small>{place} · {Math.round(progress)}%</small>
                <h1>{title}</h1>
            </div>
            <IconButton label={t.options} onClick={onOptions}><SlidersHorizontal size={22} /></IconButton>
            <div className="prayer-header-line"><i style={{ transform: `scaleX(${progress / 100})` }} /></div>
        </header>
    );
}
