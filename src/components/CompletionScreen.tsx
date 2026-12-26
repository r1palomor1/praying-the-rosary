import { useEffect, useRef, useState } from 'react';
import { CheckCircle, Home } from 'lucide-react';
import { ClipPlayer } from '../audio/clipPlayer';
import { useApp } from '../context/AppContext';
import { completionWords } from '../engine/rosaryScript';
import type { MysterySetType } from '../types';
import './CompletionScreen.css';

interface CompletionScreenProps {
    onHome: () => void;
    onRestart: () => void;
    mysteryType: MysterySetType;
    autoPlayAudio?: boolean;
}

const HOME = { en: 'Return Home', es: 'Volver al Inicio' };

export function CompletionScreen({ onHome, mysteryType, autoPlayAudio = false }: CompletionScreenProps) {
    const { language, speechRate, audioEnabled, prayerVoice } = useApp();
    const { title, mystery, blessing, phrase } = completionWords(mysteryType, language);
    const [player] = useState(() => new ClipPlayer('app'));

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
        <div className="completion-container" data-accent={mysteryType}>
            <div className="completion-content">
                <div className="completion-icon">
                    <CheckCircle size={80} />
                </div>

                <h1 className="completion-title">{title}: {mystery}</h1>
                <p className="completion-subtitle">{blessing}</p>

                <div className="completion-actions">
                    <button className="btn btn-outline" onClick={onHome}>
                        <Home size={20} />
                        {HOME[language]}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default CompletionScreen;
