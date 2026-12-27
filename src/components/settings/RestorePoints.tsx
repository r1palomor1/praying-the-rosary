import { useEffect, useState } from 'react';
import { AlertTriangle, History } from 'lucide-react';
import { COMPARED, compareData, type ComparedSection, type Difference } from '../../data-safety/compareData';
import {
    listRestorePoints, readSnapshot, snapshotsToDelete, takeSnapshot, type RestorePoint, type SnapshotReason,
} from '../../data-safety/snapshots';
import { readEverything } from '../../data-safety/storeAll';
import { goBackTo } from '../../services/restorePoints';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { DataWindow } from './DataWindow';
import { amount, describeCounts, momentText, type Language } from './dataText';

interface RestorePointsProps {
    onClose: () => void;
    /** Called after a restore, with the restore point that undoes it. */
    onRestored: (undoId: number) => void;
    language: Language;
}

type Problem = 'unavailable' | 'not-saved' | 'not-restored';
type Details = { point: RestorePoint; difference: Record<ComparedSection, Difference> };

const text = {
    en: {
        title: 'Restore points',
        intro: 'Copies of everything in the app, kept on this device. For a copy outside this device, use Export.',
        reasons: {
            daily: 'Automatic, once a day', 'before-update': 'Before an app update', 'before-import': 'Before an import',
            'before-reset': 'Before a reset', 'before-restore': 'Before a restore or undo', manual: 'Saved by you',
        } satisfies Record<SnapshotReason, string>,
        problems: {
            unavailable: 'Restore points do not work in this browser. Use Export to keep a copy.',
            'not-saved': 'The restore point could not be saved.',
            'not-restored': 'The restore did not work. Nothing was changed.',
        },
        save: 'Save a restore point now', saved: 'Restore point saved.',
        full: (date: string) => `You can keep 3 of your own. Saving this one removes yours from ${date}.`, saveAnyway: 'Tap again to save',
        loading: 'Loading…', none: 'There are no restore points yet.',
        look: 'Restore', going: 'Restoring…', back: 'Back to the list', confirm: 'Restore everything to this point',
        goTo: 'Go back to', now: 'Now', then: 'After restoring', section: 'Section',
        names: { rosary: 'Rosaries', intentions: 'Your intentions', sacred: 'Sacred Prayers', bible: 'Bible days', readings: 'Daily Readings', ai: 'Reflections and inspirations' },
        removed: (what: string, count: number) => `${what} on this device now ${count === 1 ? 'is' : 'are'} not in this restore point and would be removed.`,
        rest: 'Settings, start dates, past journeys and prayers in progress also go back.',
        canUndo: 'What you have now is saved as a restore point first, so you can undo this from the list.',
    },
    es: {
        title: 'Puntos de restauración',
        intro: 'Copias de todo lo que hay en la app, guardadas en este dispositivo. Para tener una copia fuera de él, usa Exportar.',
        reasons: {
            daily: 'Automático, una vez al día', 'before-update': 'Antes de actualizar la app', 'before-import': 'Antes de una importación',
            'before-reset': 'Antes de un restablecimiento', 'before-restore': 'Antes de restaurar o deshacer', manual: 'Guardado por ti',
        } satisfies Record<SnapshotReason, string>,
        problems: {
            unavailable: 'Los puntos de restauración no funcionan en este navegador. Usa Exportar para conservar una copia.',
            'not-saved': 'No se pudo guardar el punto de restauración.',
            'not-restored': 'La restauración no funcionó. No se cambió nada.',
        },
        save: 'Guardar un punto de restauración ahora', saved: 'Punto de restauración guardado.',
        full: (date: string) => `Puedes conservar 3 tuyos. Al guardar este se elimina el tuyo del ${date}.`, saveAnyway: 'Toca otra vez para guardar',
        loading: 'Cargando…', none: 'Todavía no hay puntos de restauración.',
        look: 'Restaurar', going: 'Restaurando…', back: 'Volver a la lista', confirm: 'Restaurar todo a este punto',
        goTo: 'Volver al', now: 'Ahora', then: 'Tras restaurar', section: 'Sección',
        names: { rosary: 'Rosarios', intentions: 'Tus intenciones', sacred: 'Oraciones Sagradas', bible: 'Días de la Biblia', readings: 'Lecturas Diarias', ai: 'Reflexiones e inspiraciones' },
        removed: (what: string, count: number) => `${what} de este dispositivo no ${count === 1 ? 'está en este punto y se eliminaría' : 'están en este punto y se eliminarían'}.`,
        rest: 'La configuración, las fechas de inicio, los recorridos anteriores y las oraciones sin terminar también vuelven atrás.',
        canUndo: 'Antes se guarda lo que tienes ahora como punto de restauración, así que puedes deshacerlo desde la lista.',
    },
};

/** The restore points of the person that saving one more would delete. The newest id is always the highest. */
function wouldRemove(points: RestorePoint[]): RestorePoint | undefined {
    const next = { id: Number.MAX_SAFE_INTEGER, createdAt: Date.now(), reason: 'manual' as const, appVersion: '' };
    const removed = snapshotsToDelete([...points, next]);
    return points.find(({ id, reason }) => reason === 'manual' && removed.includes(id));
}

export function RestorePoints({ onClose, onRestored, language }: RestorePointsProps) {
    const [points, setPoints] = useState<RestorePoint[] | null>(null);
    const [details, setDetails] = useState<Details | null>(null);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [replaces, setReplaces] = useState<RestorePoint | null>(null);
    const [saved, setSaved] = useState(false);
    const [busy, setBusy] = useState(false);
    const t = text[language];

    useEffect(() => {
        listRestorePoints().then(setPoints, () => setProblem('unavailable'));
    }, []);

    const save = async () => {
        const oldest = wouldRemove(points ?? []);
        setSaved(false);
        if (oldest && !replaces) {
            setReplaces(oldest);
            return;
        }
        setReplaces(null);
        setProblem(null);
        setBusy(true);
        try {
            await takeSnapshot('manual');
            setPoints(await listRestorePoints());
            setSaved(true);
        } catch {
            setProblem('not-saved');
        }
        setBusy(false);
    };

    const look = async (point: RestorePoint) => {
        setSaved(false);
        setReplaces(null);
        const snapshot = await readSnapshot(point.id).catch(() => undefined);
        if (snapshot) setDetails({ point, difference: compareData(readEverything(), snapshot.entries) });
        else setProblem('not-restored');
    };

    const restore = async ({ point }: Details) => {
        setBusy(true);
        try {
            onRestored(await goBackTo(point.id));
        } catch (error) {
            console.error('The restore failed, and nothing was changed:', error);
            setProblem('not-restored');
            setDetails(null);
            setBusy(false);
        }
    };

    return (
        <DataWindow title={t.title} onClose={onClose} language={language} busy={busy} step={details ? 'details' : 'list'}>
            {problem && <p className="import-notice danger" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{t.problems[problem]}</span></p>}

            {!details && problem !== 'unavailable' && (
                <>
                    <p className="import-file-date">{t.intro}</p>
                    <div className="import-actions" role="status">
                        {replaces && <p className="import-hint">{t.full(momentText(replaces.createdAt, language))}</p>}
                        <Button wide onClick={save} disabled={busy || !points}>{replaces ? t.saveAnyway : t.save}</Button>
                        {saved && <p className="import-hint">{t.saved}</p>}
                    </div>
                    {!points && <Skeleton label={t.loading} />}
                    {points?.length === 0 && <EmptyState icon={<History size={28} aria-hidden="true" />}>{t.none}</EmptyState>}
                    <ul className="data-list">
                        {points?.map((point) => (
                            <li key={point.id}>
                                <strong id={`restore-point-${point.id}`}>{momentText(point.createdAt, language)}</strong>
                                <small>{t.reasons[point.reason]}</small>
                                <small>{describeCounts(point.counts, language)}</small>
                                <Button wide look="secondary" aria-describedby={`restore-point-${point.id}`} disabled={busy} onClick={() => look(point)}>{t.look}</Button>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            {details && (
                <>
                    <p className="import-file-date">{t.goTo} <strong>{momentText(details.point.createdAt, language)}</strong></p>
                    <table className="import-table">
                        <thead><tr><th scope="col">{t.section}</th><th scope="col">{t.now}</th><th scope="col">{t.then}</th></tr></thead>
                        <tbody>
                            {COMPARED.map((section) => {
                                const { now, then, removed, broughtBack } = details.difference[section];
                                if (section === 'intentions' && now + then === 0) return null;
                                return (
                                    <tr key={section}>
                                        <th scope="row">{t.names[section]}</th>
                                        <td>{now}</td>
                                        <td>
                                            <strong>{then}</strong>
                                            {broughtBack > 0 && <small className="more">+{broughtBack}</small>}
                                            {removed > 0 && <small className="less">−{removed}</small>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {COMPARED.some((section) => details.difference[section].removed > 0) && (
                        <div className="import-notice danger">
                            <AlertTriangle size={18} aria-hidden="true" />
                            <ul>
                                {COMPARED.filter((section) => details.difference[section].removed > 0).map((section) => {
                                    const { removed } = details.difference[section];
                                    return <li key={section}>{t.removed(amount(section, removed, language), removed)}</li>;
                                })}
                            </ul>
                        </div>
                    )}
                    <p className="import-notice"><span>{t.rest} {t.canUndo}</span></p>
                    <div className="import-actions">
                        <Button wide disabled={busy} onClick={() => restore(details)}>{busy ? t.going : t.confirm}</Button>
                        <Button wide look="secondary" disabled={busy} onClick={() => setDetails(null)}>{t.back}</Button>
                    </div>
                </>
            )}
        </DataWindow>
    );
}
