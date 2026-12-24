import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Language } from './dataText';
import './ImportBackupModal.css';
import { useBackToClose } from '../../navigation/useBack';

interface DataWindowProps {
    title: string;
    onClose: () => void;
    language: Language;
    /** While something is being stored, the window stays open. */
    busy?: boolean;
    /** Which step is shown. Each one starts at the top. */
    step?: string;
    children: ReactNode;
}

/** The window for import, restore points and past journeys. */
export function DataWindow({ title, onClose, language, busy = false, step, children }: DataWindowProps) {
    useBackToClose(true, onClose, busy);
    const titleId = useId();
    const scroller = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scroller.current) scroller.current.scrollTop = 0;
    }, [step]);

    return (
        <div className="import-modal-overlay">
            <div className="import-modal" ref={scroller} role="dialog" aria-modal="true" aria-labelledby={titleId}>
                <header className="import-modal-header">
                    <h2 id={titleId}>{title}</h2>
                    <button onClick={onClose} aria-label={language === 'es' ? 'Cerrar' : 'Close'} disabled={busy}><X size={24} aria-hidden="true" /></button>
                </header>
                <div className="import-modal-body">{children}</div>
            </div>
        </div>
    );
}
