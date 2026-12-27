import { useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { archiveAndRestartBible } from '../hooks/useBibleProgress';
import { stopEverythingPlaying } from '../services/dataRefresh';
import { ConfirmModal } from './ConfirmModal';
import { Button } from './ui/Button';
import './BibleYearCelebration.css';

const TEXTS = {
    en: {
        title: '365 Days of Grace',
        text: 'You have finished the Bible in a Year. May the Spirit continue to guide you.',
        begin: 'Begin a new journey',
        keepReading: 'Keep reading',
        question: 'Begin a new journey?',
        explanation: 'The plan starts again today with day 1. Everything you have read is kept, and you can bring it back in Settings.',
        yes: 'Yes, begin',
        no: 'Keep my progress',
        close: 'Close',
        noRoom: 'There is not enough room. Nothing was changed.',
    },
    es: {
        title: '365 Días de Gracia',
        text: 'Has terminado la Biblia en un Año. Que el Espíritu te siga guiando.',
        begin: 'Comenzar un nuevo camino',
        keepReading: 'Seguir leyendo',
        question: '¿Comenzar un nuevo camino?',
        explanation: 'El plan empieza hoy otra vez con el día 1. Todo lo que has leído se conserva, y puedes recuperarlo en Configuración.',
        yes: 'Sí, comenzar',
        no: 'Mantener mi progreso',
        close: 'Cerrar',
        noRoom: 'No hay suficiente espacio. No se cambió nada.',
    },
};

interface BibleYearCelebrationProps {
    onKeepReading: () => void;
    /** The new journey has begun, with day 1. */
    onBegun?: () => void;
}

/** After the last day of Bible in a Year, on Home and on its own screen. */
export function BibleYearCelebration({ onKeepReading, onBegun }: BibleYearCelebrationProps) {
    const { language } = useApp();
    const { showToast } = useToast();
    const [isAsking, setIsAsking] = useState(false);
    const t = TEXTS[language];

    const begin = () => {
        setIsAsking(false);
        // What is being read belongs to the year that was finished
        stopEverythingPlaying();
        if (archiveAndRestartBible()) onBegun?.();
        else showToast(t.noRoom, 'info', 5000);
    };

    return (
        <section className="bible-year" aria-labelledby="bible-year-title">
            <span className="bible-year-trophy" aria-hidden="true"><Trophy size={28} /></span>
            <h2 id="bible-year-title" className="bible-year-title">{t.title}</h2>
            <p className="bible-year-text">{t.text}</p>
            <div className="bible-year-actions">
                <Button onClick={() => setIsAsking(true)}><RotateCcw size={18} />{t.begin}</Button>
                <Button look="secondary" onClick={onKeepReading}>{t.keepReading}</Button>
            </div>
            <ConfirmModal
                isOpen={isAsking}
                look="primary"
                title={t.question}
                message={t.explanation}
                confirmText={t.yes}
                cancelText={t.no}
                closeLabel={t.close}
                onConfirm={begin}
                onCancel={() => setIsAsking(false)}
            />
        </section>
    );
}
