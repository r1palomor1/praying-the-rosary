import { useEffect, useState } from 'react';
import { downloadOfflineAudio, lookAtOfflineAudio, removeOfflineAudio, stopOfflineDownload, useOfflineAudio } from '../../audio/offlineAudio';
import type { Language } from '../../types';
import { Button } from '../ui/Button';
import { DataWindow } from './DataWindow';
import './AudioWindows.css';

const text = {
    en: {
        title: 'Download prayers for offline',
        intro: 'With the recorded voices on this device, you can pray without internet.',
        names: { en: 'English', es: 'Spanish' },
        download: 'Download', stop: 'Stop', remove: 'Remove', confirm: 'Tap again to remove',
        unknown: 'Looking…', complete: 'On this device', partly: (percent: number) => `${percent}% is on this device`,
        unavailable: 'Not possible now. Check your internet connection.', failed: 'It did not finish. Check your internet connection and your free space, then try again.',
    },
    es: {
        title: 'Descargar oraciones sin conexión',
        intro: 'Con las voces grabadas en este dispositivo, puedes rezar sin internet.',
        names: { en: 'Inglés', es: 'Español' },
        download: 'Descargar', stop: 'Detener', remove: 'Eliminar', confirm: 'Toca otra vez para eliminar',
        unknown: 'Buscando…', complete: 'En este dispositivo', partly: (percent: number) => `${percent} % está en este dispositivo`,
        unavailable: 'No es posible ahora. Revisa tu conexión a internet.', failed: 'No terminó. Revisa tu conexión a internet y el espacio libre, e inténtalo otra vez.',
    },
};

export function OfflineAudio({ onClose, language }: { onClose: () => void; language: Language }) {
    const t = text[language];
    const states = useOfflineAudio();
    const [asksToRemove, setAsksToRemove] = useState<Language | null>(null);
    useEffect(() => { for (const one of ['en', 'es'] as const) void lookAtOfflineAudio(one); }, []);
    const size = (bytes: number) => `${(bytes / 1e6).toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

    const action = (one: Language) => {
        const { status } = states[one];
        const [label, onClick] = status === 'downloading' ? [t.stop, () => stopOfflineDownload(one)] as const
            : status !== 'complete' ? [t.download, () => void downloadOfflineAudio(one)] as const
            : asksToRemove !== one ? [t.remove, () => setAsksToRemove(one)] as const
            : [t.confirm, () => {
                setAsksToRemove(null);
                void removeOfflineAudio(one);
            }] as const;
        const isMain = status !== 'downloading' && status !== 'complete';
        return (
            <Button wide look={isMain ? 'primary' : 'secondary'} disabled={status === 'unknown'} onClick={onClick} aria-label={`${label}: ${t.names[one]}`}>
                {label}
            </Button>
        );
    };

    return (
        <DataWindow title={t.title} onClose={onClose} language={language}>
            <p>{t.intro}</p>
            {(language === 'es' ? ['es', 'en'] as const : ['en', 'es'] as const).map((one) => {
                const { status, kept, total, bytes } = states[one];
                const percent = total ? Math.floor((kept / total) * 100) : 0;
                return (
                    <section key={one} className="audio-window-part">
                        <h3>{t.names[one]}{bytes > 0 && <small> {size(bytes)}</small>}</h3>
                        <p aria-live="polite">
                            {status === 'complete' || status === 'unknown' || status === 'unavailable' || status === 'failed' ? t[status] : t.partly(percent)}
                        </p>
                        {status === 'downloading' && <progress value={kept} max={total || 1} aria-label={t.names[one]} />}
                        {action(one)}
                    </section>
                );
            })}
        </DataWindow>
    );
}
