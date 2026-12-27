import { Fragment } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ImportChoices, ImportPlan, SectionId } from '../../data-safety/mergeBackup';
import { SECTIONS } from '../../data-safety/mergeBackup';
import { findKeyEntry } from '../../data-safety/keyRegistry';
import type { BackupData } from '../../utils/backupManager';
import { PAST_JOURNEYS_PLACE, amount, dayText, journeyText, momentText, type Language } from './dataText';

interface ImportPreviewProps {
    backup: BackupData;
    /** False when the file was changed or damaged after it was saved. */
    intact: boolean;
    plan: ImportPlan;
    choices: ImportChoices;
    onChange: (choices: ImportChoices) => void;
    language: Language;
}

const text = {
    en: {
        from: 'Backup from',
        damaged: 'This file was changed or damaged after it was saved. Check the numbers before you import it.',
        section: 'Section', device: 'This device', file: 'In the file', after: 'After',
        names: { rosary: 'Rosary', sacred: 'Sacred Prayers', bible: 'Bible in a Year', readings: 'Daily Readings', ai: 'Reflections and inspirations', settings: 'Settings' },
        intentions: 'Your intentions', withRosary: 'part of Rosary',
        units: { rosary: 'Rosaries', sacred: 'days', bible: 'days read', readings: 'days', ai: 'saved', settings: 'settings' },
        change: (count: number) => (count === 1 ? '1 changes' : `${count} change`),
        noChange: 'no change', removed: 'fewer',
        how: 'How to import',
        merge: 'Merge (recommended)', mergeText: 'Adds what is in the file. Nothing on this device is removed. Settings come from the file; untick Settings to keep yours.',
        replace: 'Replace', replaceText: 'Uses the file instead of what is on this device, for the sections you ticked.',
        lost: (what: string, count: number) => `${what} on this device ${count === 1 ? 'is' : 'are'} not in the file and would be removed.`,
        lostReadings: (what: string) => `${what} on this device would be removed or lose some readings.`,
        chapters: (count: number) => (count === 1 ? '1 single Bible chapter' : `${count} single Bible chapters`),
        finished: (count: number) => (count === 1 ? '1 finished Bible journey' : `${count} finished Bible journeys`),
        nothingLost: 'Nothing on this device would be lost.',
        whichJourney: 'Which Bible journey do you want to continue?', whyJourney: 'They began on different days, so they cannot be combined.',
        onDevice: 'On this device', inFile: 'In the file',
        otherKept: `The other journey is kept in ${PAST_JOURNEYS_PLACE.en}.`,
        yoursKept: (journey: string) => `Your Bible journey on this device (${journey}) is kept in ${PAST_JOURNEYS_PLACE.en}.`,
        startDate: { rosary: 'Rosary start date', sacred: 'Sacred Prayers start date' },
        useFileDate: (file: string, device: string) => `Use ${file} from the file instead of ${device}`,
        dateReplaced: (device: string, file: string) => `${device} becomes ${file}`,
        unknown: (count: number) => (count === 1 ? '1 item in this file is not known to this version of the app and is left out.' : `${count} items in this file are not known to this version of the app and are left out.`),
        unusable: 'These could not be read and are left out:',
    },
    es: {
        from: 'Copia de seguridad del',
        damaged: 'Este archivo se modificó o se dañó después de guardarse. Revisa los números antes de importarlo.',
        section: 'Sección', device: 'Este dispositivo', file: 'En el archivo', after: 'Después',
        names: { rosary: 'Rosario', sacred: 'Oraciones Sagradas', bible: 'Biblia en un Año', readings: 'Lecturas Diarias', ai: 'Reflexiones e inspiraciones', settings: 'Configuración' },
        intentions: 'Tus intenciones', withRosary: 'parte de Rosario',
        units: { rosary: 'Rosarios', sacred: 'días', bible: 'días leídos', readings: 'días', ai: 'guardadas', settings: 'ajustes' },
        change: (count: number) => (count === 1 ? '1 cambia' : `${count} cambian`),
        noChange: 'sin cambios', removed: 'menos',
        how: 'Cómo importar',
        merge: 'Combinar (recomendado)', mergeText: 'Añade lo que hay en el archivo. No se elimina nada de este dispositivo. La configuración se toma del archivo; desmarca Configuración para conservar la tuya.',
        replace: 'Reemplazar', replaceText: 'Usa el archivo en lugar de lo que hay en este dispositivo, en las secciones marcadas.',
        lost: (what: string, count: number) => `${what} de este dispositivo no ${count === 1 ? 'está en el archivo y se eliminaría' : 'están en el archivo y se eliminarían'}.`,
        lostReadings: (what: string, count: number) => `${what} de este dispositivo se ${count === 1 ? 'eliminaría o perdería' : 'eliminarían o perderían'} algunas lecturas.`,
        chapters: (count: number) => (count === 1 ? '1 capítulo suelto de la Biblia' : `${count} capítulos sueltos de la Biblia`),
        finished: (count: number) => (count === 1 ? '1 recorrido bíblico terminado' : `${count} recorridos bíblicos terminados`),
        nothingLost: 'No se perdería nada de este dispositivo.',
        whichJourney: '¿Qué recorrido bíblico quieres continuar?', whyJourney: 'Empezaron en días diferentes, así que no se pueden combinar.',
        onDevice: 'En este dispositivo', inFile: 'En el archivo',
        otherKept: `El otro recorrido se conserva en ${PAST_JOURNEYS_PLACE.es}.`,
        yoursKept: (journey: string) => `Tu recorrido bíblico de este dispositivo (${journey}) se conserva en ${PAST_JOURNEYS_PLACE.es}.`,
        startDate: { rosary: 'Fecha de inicio del Rosario', sacred: 'Fecha de inicio de Oraciones Sagradas' },
        useFileDate: (file: string, device: string) => `Usar ${file} del archivo en lugar de ${device}`,
        dateReplaced: (device: string, file: string) => `${device} pasa a ser ${file}`,
        unknown: (count: number) => (count === 1 ? 'Esta versión de la app no conoce 1 elemento del archivo y lo omite.' : `Esta versión de la app no conoce ${count} elementos del archivo y los omite.`),
        unusable: 'Esto no se pudo leer y se omite:',
    },
};

/** What the import would do, with every choice on one screen, so the numbers always match the choices. */
export function ImportPreview({ backup, intact, plan, choices, onChange, language }: ImportPreviewProps) {
    const t = text[language];
    const { sections, intentions, startDates, bible, unknown, unusable } = plan.summary;
    const replace = choices.mode === 'replace';
    const waitingForJourney = bible.needsChoice && !choices.bible;

    const toggle = (section: SectionId) => {
        const chosen = choices.sections.includes(section);
        onChange({ ...choices, sections: SECTIONS.filter((other) => (other === section ? !chosen : choices.sections.includes(other))) });
    };
    const toggleStartDate = (section: 'rosary' | 'sacred') => {
        const chosen = choices.startDatesFromFile ?? [];
        onChange({ ...choices, startDatesFromFile: chosen.includes(section) ? chosen.filter((other) => other !== section) : [...chosen, section] });
    };

    const losses = SECTIONS.filter((section) => section !== 'settings' && sections[section].lost > 0).map((section) => {
        const { lost } = sections[section];
        const what = amount(section, lost, language);
        return section === 'readings' ? t.lostReadings(what, lost) : t.lost(what, lost);
    });
    if (intentions.lost > 0) losses.unshift(t.lost(amount('intentions', intentions.lost, language), intentions.lost));
    if (bible.lostChapters > 0) losses.push(t.lost(t.chapters(bible.lostChapters), bible.lostChapters));
    if (bible.lostFinished > 0) losses.push(t.lost(t.finished(bible.lostFinished), bible.lostFinished));

    const leftOut = [...new Set([...unusable, ...Object.keys(backup.unreadable ?? {})])].map((key) => findKeyEntry(key)?.label[language] ?? key);
    const deviceJourneyKept = replace && plan.archive.some((journey) => journey.start_date === bible.device.startDate && bible.device.startDate !== '');

    return (
        <>
            <p className="import-file-date">{t.from} <strong>{momentText(backup.timestamp, language)}</strong></p>
            {!intact && <p className="import-notice warning" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{t.damaged}</span></p>}

            <table className="import-table">
                <thead>
                    <tr><th scope="col">{t.section}</th><th scope="col">{t.device}</th><th scope="col">{t.file}</th><th scope="col">{t.after}</th></tr>
                </thead>
                <tbody>
                    {SECTIONS.map((section) => {
                        const { device, file, after, added, lost } = sections[section];
                        const isSettings = section === 'settings';
                        const undecided = section === 'bible' && waitingForJourney;
                        return (
                            <Fragment key={section}>
                                <tr data-section={section} className={choices.sections.includes(section) ? '' : 'off'}>
                                    <th scope="row">
                                        <label>
                                            <input type="checkbox" checked={choices.sections.includes(section)} onChange={() => toggle(section)} />
                                            <span>{t.names[section]}<small>{t.units[section]}</small></span>
                                        </label>
                                    </th>
                                    <td>{isSettings ? '–' : device}</td>
                                    <td>{file}</td>
                                    <td>
                                        {isSettings ? <small>{added > 0 ? t.change(added) : t.noChange}</small> : undecided ? '?' : <strong>{after}</strong>}
                                        {!isSettings && !undecided && added > 0 && <small className="more">+{added}</small>}
                                        {!isSettings && lost > 0 && <small className="less">−{lost}</small>}
                                    </td>
                                </tr>
                                {section === 'rosary' && intentions.device + intentions.file > 0 && (
                                    <tr data-section="intentions" className={choices.sections.includes(section) ? '' : 'off'}>
                                        <th scope="row"><span>{t.intentions}<small>{t.withRosary}</small></span></th>
                                        <td>{intentions.device}</td>
                                        <td>{intentions.file}</td>
                                        <td>
                                            <strong>{intentions.after}</strong>
                                            {intentions.added > 0 && <small className="more">+{intentions.added}</small>}
                                            {intentions.lost > 0 && <small className="less">−{intentions.lost}</small>}
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>

            <fieldset className="import-choice">
                <legend>{t.how}</legend>
                {(['merge', 'replace'] as const).map((mode) => (
                    <label key={mode} className={`import-card ${mode} ${choices.mode === mode ? 'active' : ''}`}>
                        <input type="radio" name="import-mode" checked={choices.mode === mode} onChange={() => onChange({ ...choices, mode })} />
                        <span><strong>{t[mode]}</strong>{mode === 'merge' ? t.mergeText : t.replaceText}</span>
                    </label>
                ))}
                {replace && losses.length === 0 && <p className="import-notice">{t.nothingLost}</p>}
                {replace && losses.length > 0 && (
                    <div className="import-notice danger" role="status">
                        <AlertTriangle size={18} aria-hidden="true" />
                        <ul>{losses.map((loss) => <li key={loss}>{loss}</li>)}</ul>
                    </div>
                )}
                {deviceJourneyKept && <p className="import-notice">{t.yoursKept(journeyText(bible.device, language))}</p>}
            </fieldset>

            {bible.needsChoice && (
                <fieldset className="import-choice">
                    <legend>{t.whichJourney}</legend>
                    <p className="import-hint">{t.whyJourney}</p>
                    {(['device', 'backup'] as const).map((from) => (
                        <label key={from} className={`import-card ${choices.bible === from ? 'active' : ''}`}>
                            <input type="radio" name="import-bible" checked={choices.bible === from} onChange={() => onChange({ ...choices, bible: from })} />
                            <span><strong>{from === 'device' ? t.onDevice : t.inFile}</strong>{journeyText(from === 'device' ? bible.device : bible.file, language)}</span>
                        </label>
                    ))}
                    <p className="import-hint">{t.otherKept}</p>
                </fieldset>
            )}

            {startDates.map(({ section, device, file }) => (
                <fieldset key={section} className="import-choice">
                    <legend>{t.startDate[section]}</legend>
                    {replace ? <p className="import-hint">{t.dateReplaced(dayText(device, language), dayText(file, language))}</p> : (
                        <label className="import-card">
                            <input type="checkbox" checked={choices.startDatesFromFile?.includes(section) ?? false} onChange={() => toggleStartDate(section)} />
                            <span>{t.useFileDate(dayText(file, language), dayText(device, language))}</span>
                        </label>
                    )}
                </fieldset>
            ))}

            {unknown.length > 0 && <p className="import-notice">{t.unknown(unknown.length)}</p>}
            {leftOut.length > 0 && <p className="import-notice">{t.unusable} {leftOut.join(', ')}</p>}
        </>
    );
}
