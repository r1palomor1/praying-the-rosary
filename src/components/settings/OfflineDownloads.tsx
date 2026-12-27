import { useEffect, useState } from 'react';
import { offlineAudio } from '../../audio/offlineAudio';
import { offlineBible } from '../../services/bibleText';
import type { Language } from '../../types';
import { Button } from '../ui/Button';
import { DataWindow } from './DataWindow';
import './AudioWindows.css';

const text = {
    en: {
        prayers: { title: 'Download prayers for offline', intro: 'With the recorded voices on this device, you can pray without internet.' },
        bible: { title: 'Download the whole Bible', intro: 'With the Bible on this device, you can read Bible in a Year without internet.' },
        names: { en: 'English', es: 'Spanish' },
        download: 'Download', stop: 'Stop', remove: 'Remove', confirm: 'Tap again to remove',
        unknown: 'Looking…', complete: 'On this device', partly: (percent: number) => `${percent}% is on this device`,
        unavailable: 'Not possible now. Check your internet connection.', failed: 'It did not finish. Check your internet connection and your free space, then try again.',
    },
    es: {
        prayers: { title: 'Descargar oraciones sin conexión', intro: 'Con las voces grabadas en este dispositivo, puedes rezar sin internet.' },
        bible: { title: 'Descargar toda la Biblia', intro: 'Con la Biblia en este dispositivo, puedes leer la Biblia en un Año sin internet.' },
        names: { en: 'Inglés', es: 'Español' },
        download: 'Descargar', stop: 'Detener', remove: 'Eliminar', confirm: 'Toca otra vez para eliminar',
        unknown: 'Buscando…', complete: 'En este dispositivo', partly: (percent: number) => `${percent} % está en este dispositivo`,
        unavailable: 'No es posible ahora. Revisa tu conexión a internet.', failed: 'No terminó. Revisa tu conexión a internet y el espacio libre, e inténtalo otra vez.',
    },
};

const filesOf = { prayers: offlineAudio, bible: offlineBible };

/** What can be put on the device: the recorded prayers, or the Bible. */
export function OfflineDownloads({ what, onClose, language }: { what: keyof typeof filesOf; onClose: () => void; language: Language }) {
    const t = text[language];
    const files = filesOf[what];
    const states = files.useStates();
    const [asksToRemove, setAsksToRemove] = useState<Language | null>(null);
    useEffect(() => { for (const one of ['en', 'es'] as const) void files.look(one); }, [files]);
    const size = (bytes: number) => `${(bytes / 1e6).toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

    const action = (one: Language) => {
        const { status } = states[one];
        const [label, onClick] = status === 'downloading' ? [t.stop, () => files.stop(one)] as const
            : status !== 'complete' ? [t.download, () => void files.download(one)] as const
            : asksToRemove !== one ? [t.remove, () => setAsksToRemove(one)] as const
            : [t.confirm, () => {
                setAsksToRemove(null);
                void files.remove(one);
            }] as const;
        const isMain = status !== 'downloading' && status !== 'complete';
        return (
            <Button wide look={isMain ? 'primary' : 'secondary'} disabled={status === 'unknown'} onClick={onClick} aria-label={`${label}: ${t.names[one]}`}>
                {label}
            </Button>
        );
    };

    return (
        <DataWindow title={t[what].title} onClose={onClose} language={language}>
            <p>{t[what].intro}</p>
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
