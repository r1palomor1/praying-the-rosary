import type { ReactNode } from 'react';
import { Dialog } from '../ui/Dialog';
import type { Language } from './dataText';
import './ImportBackupModal.css';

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

/** The window for import, restore points, past journeys, voices and offline prayers. */
export function DataWindow({ title, onClose, language, busy = false, step, children }: DataWindowProps) {
    return (
        <Dialog className="import-modal" title={title} closeLabel={language === 'es' ? 'Cerrar' : 'Close'} onClose={onClose} isBusy={busy} staysOpen step={step}>
            {children}
        </Dialog>
    );
}
