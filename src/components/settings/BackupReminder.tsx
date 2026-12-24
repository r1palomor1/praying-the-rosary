import { snoozeBackupReminder, useBackupReminder } from '../../services/backupReminder';
import type { Language } from './dataText';
import './BackupReminder.css';

const text = {
    en: { due: 'It is a good time to save a backup of your prayers.', save: 'Back up', later: 'Not now' },
    es: { due: 'Es un buen momento para guardar una copia de tus oraciones.', save: 'Guardar copia', later: 'Ahora no' },
};

/** One quiet line in Settings, under Data Management. Shows nothing when there is no need for a backup. */
export function BackupReminder({ onExport, language }: { onExport: () => void; language: Language }) {
    const isDue = useBackupReminder();
    if (!isDue) return null;
    const t = text[language];
    return (
        <div className="backup-reminder">
            <p>{t.due}</p>
            <button onClick={onExport}>{t.save}</button>
            <button onClick={snoozeBackupReminder}>{t.later}</button>
        </div>
    );
}

/**
 * The dot on the gear of Home and of the Rosary home, never on a screen where someone prays or reads.
 * Its button needs `position: relative`, and `aria-describedby="backup-dot"` while the dot is there.
 */
export function BackupDot({ isDue, language }: { isDue: boolean; language: Language }) {
    if (!isDue) return null;
    return (
        <span className="backup-dot">
            <span id="backup-dot" hidden>{text[language].due}</span>
        </span>
    );
}
