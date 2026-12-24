import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Upload } from 'lucide-react';
import { SECTIONS, planImport, type ImportChoices, type ImportSummary } from '../../data-safety/mergeBackup';
import { readEverything } from '../../data-safety/storeAll';
import { copyFromOlderVersion, importBackup, lastImport, undoLastImport } from '../../services/importBackup';
import { BackupFileError, BackupManager, type BackupData } from '../../utils/backupManager';
import { DataWindow } from './DataWindow';
import { ImportPreview } from './ImportPreview';
import { PAST_JOURNEYS_PLACE, amount, journeyText, momentText, type Language } from './dataText';

interface ImportBackupModalProps {
    onClose: () => void;
    language: Language;
}

type Problem = 'not-a-backup' | 'newer-version' | 'unreadable' | 'storage-full' | 'failed' | 'undo-failed';
type Step = { at: 'choose' } | { at: 'preview'; backup: BackupData; intact: boolean } | { at: 'result'; summary: ImportSummary } | { at: 'undone' };

const START: ImportChoices = { mode: 'merge', sections: SECTIONS };

const text = {
    en: {
        title: 'Import Data Backup', chooseFile: 'Choose file',
        intro: 'Choose a backup file you saved with this app. Nothing changes until you have seen what it would do.',
        problems: {
            'not-a-backup': 'This file is not a Praying the Rosary backup.',
            'newer-version': 'This file was made by a newer version of the app. Close the app, open it again to update it, and try once more.',
            unreadable: 'This file could not be opened.',
            'storage-full': "There is not enough room in this app's storage. Nothing was imported and nothing was changed.",
            failed: 'The import did not work. Nothing was changed.',
            'undo-failed': 'The import could not be undone. Nothing was changed.',
        },
        lastImport: 'Your last import', undoText: 'Takes out what the import added. What you prayed, read or saved since stays.',
        undo: 'Undo import', confirmUndo: 'Tap again to undo',
        olderCopy: 'A copy from before an earlier import', openCopy: 'Look at this copy',
        run: 'Import', running: 'Importing…', otherFile: 'Choose another file',
        chooseJourney: 'Choose a Bible journey first.', nothingNew: 'Everything you ticked is already on this device.',
        done: 'Import finished', added: 'Added', removed: 'Removed', settingsChanged: (count: number) => (count === 1 ? '1 setting changed' : `${count} settings changed`),
        current: 'Your Bible journey now', others: `The other journey is in ${PAST_JOURNEYS_PLACE.en}.`, ready: 'Done',
        noMore: 'Nothing new was added.',
        undone: 'Import undone', undoneText: 'Everything is as it was before the import. What you prayed, read or saved since is still here.',
    },
    es: {
        title: 'Importar Datos', chooseFile: 'Elegir archivo',
        intro: 'Elige una copia de seguridad guardada con esta app. Nada cambia hasta que hayas visto lo que haría.',
        problems: {
            'not-a-backup': 'Este archivo no es una copia de seguridad de Praying the Rosary.',
            'newer-version': 'Este archivo se creó con una versión más nueva de la app. Cierra la app, ábrela de nuevo para actualizarla e inténtalo otra vez.',
            unreadable: 'No se pudo abrir este archivo.',
            'storage-full': 'No hay suficiente espacio en el almacenamiento de esta app. No se importó ni se cambió nada.',
            failed: 'La importación no funcionó. No se cambió nada.',
            'undo-failed': 'No se pudo deshacer la importación. No se cambió nada.',
        },
        lastImport: 'Tu última importación', undoText: 'Quita lo que añadió la importación. Lo que has rezado, leído o guardado desde entonces se conserva.',
        undo: 'Deshacer importación', confirmUndo: 'Toca otra vez para deshacer',
        olderCopy: 'Una copia anterior a otra importación', openCopy: 'Ver esta copia',
        run: 'Importar', running: 'Importando…', otherFile: 'Elegir otro archivo',
        chooseJourney: 'Elige primero un recorrido bíblico.', nothingNew: 'Todo lo que marcaste ya está en este dispositivo.',
        done: 'Importación terminada', added: 'Añadido', removed: 'Eliminado', settingsChanged: (count: number) => (count === 1 ? '1 ajuste cambiado' : `${count} ajustes cambiados`),
        current: 'Tu recorrido bíblico ahora', others: `El otro recorrido está en ${PAST_JOURNEYS_PLACE.es}.`, ready: 'Listo',
        noMore: 'No se añadió nada nuevo.',
        undone: 'Importación deshecha', undoneText: 'Todo está como antes de la importación. Lo que has rezado, leído o guardado desde entonces sigue aquí.',
    },
};

/** What was added and removed, from the same numbers the preview showed. */
function ResultList({ summary, language }: { summary: ImportSummary; language: Language }) {
    const t = text[language];
    const counted = SECTIONS.filter((section) => section !== 'settings');
    const added = counted.filter((section) => summary.sections[section].added > 0);
    const removed = counted.filter((section) => summary.sections[section].lost > 0);
    const settings = summary.sections.settings.added;
    if (added.length + removed.length + settings === 0) return <p>{t.noMore}</p>;
    return (
        <ul className="import-result">
            {added.map((section) => <li key={section}>{t.added}: {amount(section, summary.sections[section].added, language)}</li>)}
            {removed.map((section) => <li key={`${section}-removed`}>{t.removed}: {amount(section, summary.sections[section].lost, language)}</li>)}
            {settings > 0 && <li>{t.settingsChanged(settings)}</li>}
        </ul>
    );
}

export function ImportBackupModal({ onClose, language }: ImportBackupModalProps) {
    const fileInput = useRef<HTMLInputElement>(null);
    const [step, setStep] = useState<Step>({ at: 'choose' });
    const [choices, setChoices] = useState<ImportChoices>(START);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirmUndo, setConfirmUndo] = useState(false);
    const [previous] = useState(() => ({ record: lastImport(), copy: copyFromOlderVersion() }));

    const t = text[language];
    const backup = step.at === 'preview' ? step.backup : null;
    const plan = useMemo(() => (backup ? planImport(readEverything(), backup, choices) : null), [backup, choices]);
    const waitingForJourney = Boolean(plan?.summary.bible.needsChoice) && !choices.bible;
    const nothingToDo = plan !== null && Object.keys(plan.writes).length + plan.removes.length === 0;

    const show = async (opened: BackupData) => {
        const intact = await BackupManager.isIntact(opened);
        setProblem(null);
        setChoices(START);
        setStep({ at: 'preview', backup: opened, intact });
    };

    const openFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        // The same file can be chosen again.
        event.target.value = '';
        if (!file) return;
        try {
            await show(await BackupManager.parseBackupFile(file));
        } catch (error) {
            setStep({ at: 'choose' });
            setProblem(error instanceof BackupFileError ? error.problem : 'unreadable');
        }
    };

    /** The one way an import is run. It gets the file and the choices from the button, never from state that is about to change. */
    const run = async (chosen: BackupData, withChoices: ImportChoices) => {
        setBusy(true);
        setProblem(null);
        const result = await importBackup(chosen, withChoices);
        setBusy(false);
        if (result.ok) setStep({ at: 'result', summary: result.summary });
        else setProblem(result.reason);
    };

    const undo = () => {
        setConfirmUndo(false);
        if (undoLastImport()) {
            setProblem(null);
            setStep({ at: 'undone' });
        } else {
            setProblem('undo-failed');
        }
    };

    const bibleAfter = step.at === 'result' && step.summary.bible.needsChoice
        ? step.summary.bible[choices.bible === 'backup' ? 'file' : 'device']
        : null;

    return (
        <DataWindow title={t.title} onClose={onClose} language={language} busy={busy} step={step.at}>
            {problem && (
                <p className="import-notice danger" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{t.problems[problem]}</span></p>
            )}
            <input type="file" accept=".json,.txt,application/json,text/plain" ref={fileInput} hidden onChange={openFile} />

            {step.at === 'choose' && (
                <div className="import-step">
                    <Upload size={48} className="import-icon" aria-hidden="true" />
                    <p>{t.intro}</p>
                    <button className="import-btn-primary" onClick={() => fileInput.current?.click()}>{t.chooseFile}</button>

                    {previous.record && (
                        <section className="import-previous">
                            <h3><History size={18} aria-hidden="true" />{t.lastImport}: {momentText(previous.record.createdAt, language)}</h3>
                            <p>{t.undoText}</p>
                            <button className="import-btn-secondary" onClick={() => (confirmUndo ? undo() : setConfirmUndo(true))}>
                                {confirmUndo ? t.confirmUndo : t.undo}
                            </button>
                        </section>
                    )}
                    {!previous.record && previous.copy && (
                        <section className="import-previous">
                            <h3><History size={18} aria-hidden="true" />{t.olderCopy}: {momentText(previous.copy.timestamp, language)}</h3>
                            <button className="import-btn-secondary" onClick={() => previous.copy && show(previous.copy)}>{t.openCopy}</button>
                        </section>
                    )}
                </div>
            )}

            {step.at === 'preview' && plan && (
                <>
                    <ImportPreview backup={step.backup} intact={step.intact} plan={plan} choices={choices} onChange={setChoices} language={language} />
                    <footer className="import-actions">
                        {(waitingForJourney || nothingToDo) && <p className="import-hint" role="status">{waitingForJourney ? t.chooseJourney : t.nothingNew}</p>}
                        <button className="import-btn-primary" disabled={busy || waitingForJourney || nothingToDo} onClick={() => run(step.backup, choices)}>
                            {busy ? t.running : t.run}
                        </button>
                        <button className="import-btn-secondary" disabled={busy} onClick={() => fileInput.current?.click()}>{t.otherFile}</button>
                    </footer>
                </>
            )}

            {step.at === 'result' && (
                <div className="import-step">
                    <CheckCircle2 size={56} className="import-icon success" aria-hidden="true" />
                    <div role="status"><h3>{t.done}</h3></div>
                    <ResultList summary={step.summary} language={language} />
                    {bibleAfter && <p>{t.current}: {journeyText(bibleAfter, language)}. {t.others}</p>}
                    <button className="import-btn-primary" onClick={onClose}>{t.ready}</button>
                    <button className="import-btn-secondary" onClick={undo}>{t.undo}</button>
                </div>
            )}

            {step.at === 'undone' && (
                <div className="import-step">
                    <CheckCircle2 size={56} className="import-icon success" aria-hidden="true" />
                    <div role="status"><h3>{t.undone}</h3></div>
                    <p>{t.undoneText}</p>
                    <button className="import-btn-primary" onClick={onClose}>{t.ready}</button>
                </div>
            )}
        </DataWindow>
    );
}
