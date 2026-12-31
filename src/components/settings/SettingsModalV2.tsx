import { useState, useEffect } from 'react';
import { Info, Bug } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { subscribeToData } from '../../data-safety/dataEvents';
import { canShareBackup, exportBackup, saveBackupFile, type ExportResult } from '../../services/exportBackup';
import { restoreBibleBackup } from '../../services/bibleJourneys';
import { resetInProgressPrayers } from '../../services/resetProgress';
import { goBackTo } from '../../services/restorePoints';
import { isDebugMode } from '../../utils/debugMode';
import { canVibrate, vibrateFor } from '../../utils/haptics';
import { getVersionInfo, formatDateTime, type VersionInfo } from '../../utils/version';
import { getRosaryStartDate, setRosaryStartDate, getSacredStartDate, setSacredStartDate, getBibleStartDate, setBibleStartDate } from '../../utils/progressSettings';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { VersionModal } from '../VersionModal';
import { TextSizeModal } from './TextSizeModal';
import { DateEditModal } from './DateEditModal';
import { ImportBackupModal } from './ImportBackupModal';
import { RestorePoints } from './RestorePoints';
import { PastJourneys } from './PastJourneys';
import { BiblePlanSettings } from './BiblePlanSettings';
import { biblePlanName, biblePlanText } from './biblePlanText';
import { GeneralSection } from './GeneralSection';
import { AISection } from './AISection';
import { ProgressTrackingSection } from './ProgressTrackingSection';
import { DisplaySection } from './DisplaySection';
import { AudioSection } from './AudioSection';
import { AnnouncementModal } from './AnnouncementModal';
import { ANNOUNCEMENTS } from './announcementText';
import { SilenceModal } from './SilenceModal';
import { silenceName } from './silenceText';
import { OfflineDownloads } from './OfflineDownloads';
import { VoiceSettings } from './VoiceSettings';
import { voiceName } from './voiceText';
import { resetBibleProgress, hasBibleBackup, useBibleProgress } from '../../hooks/useBibleProgress';
import './SettingsV2.css';

interface SettingsModalV2Props {
    isOpen: boolean;
    onClose: () => void;
    currentMysteryName?: string; // Optional, for compatibility
}

export function SettingsModalV2({ isOpen, onClose, currentMysteryName: _currentMysteryName }: SettingsModalV2Props) {
    const { language, setLanguage, speechRate, setSpeechRate, fontSize, setFontSize, setDebugOpen, announcement, setAnnouncement, prayerVoice, keepScreenOn, setKeepScreenOn, beadVibration, setBeadVibration, meditationSilence, setMeditationSilence } = useApp();
    const { showToast } = useToast();
    const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
    const [rosaryStartDate, setRosaryStartDateState] = useState<string>('');
    const [sacredStartDate, setSacredStartDateState] = useState<string>('');
    const [bibleStartDate, setBibleStartDateState] = useState<string>('');
    const { plan: biblePlan } = useBibleProgress();
    const [rosaryReminder, setRosaryReminder] = useState(() => {
        return localStorage.getItem('rosary_reminder_enabled') === 'true';
    });

    // Modal states
    const [showTextSizeModal, setShowTextSizeModal] = useState(false);
    const [showDateModal, setShowDateModal] = useState(false);
    const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
    const [showConfirmReset, setShowConfirmReset] = useState(false);
    const [showConfirmBibleReset, setShowConfirmBibleReset] = useState(false);
    const [showVersionModal, setShowVersionModal] = useState(false);
    const [dataWindow, setDataWindow] = useState<'import' | 'restore-points' | 'past-journeys' | 'silence' | 'voices' | 'offline' | 'offline-bible' | 'bible-plan' | null>(null);
    const [bibleRestoreFailed, setBibleRestoreFailed] = useState(false);
    const [bibleResetFailed, setBibleResetFailed] = useState(false);
    const [exportFailed, setExportFailed] = useState(false);
    const [hasBibleBackupFlag, setHasBibleBackupFlag] = useState(false);


    // Fetch version info and start dates on mount, and read the stored values again after an import, undo or restore
    useEffect(() => {
        const readStored = () => {
            setRosaryStartDateState(getRosaryStartDate() || '');
            setSacredStartDateState(getSacredStartDate() || '');
            setBibleStartDateState(getBibleStartDate() || '');
            setHasBibleBackupFlag(hasBibleBackup());
            setRosaryReminder(localStorage.getItem('rosary_reminder_enabled') === 'true');
        };

        getVersionInfo().then(setVersionInfo);
        readStored();
        return subscribeToData(['rosary', 'sacred', 'bible', 'settings'], readStored);
    }, []);

    // Listen for Bible start date changes
    useEffect(() => {
        const handleBibleDateChange = () => {
            setBibleStartDateState(getBibleStartDate() || '');
        };

        window.addEventListener('bible-start-date-changed', handleBibleDateChange);

        return () => {
            window.removeEventListener('bible-start-date-changed', handleBibleDateChange);
        };
    }, []);

    if (!isOpen) return null;

    // Translations
    const translations = {
        en: {
            title: 'SETTINGS',
            general: 'General',
            language: 'Language',
            clearProgress: 'Reset Rosary & Sacred Prayers',
            progressReset: 'Progress reset. Your history is safe.',
            restored: 'Everything is back to that restore point.',
            restoreUndone: 'Restore undone.',
            restoreNotUndone: 'It could not be undone here. Use Restore points in Settings.',
            undo: 'Undo',
            resetOptions: 'Data & Reset Options',
            display: 'Display',
            audio: 'Audio',
            speed: 'Playback Speed',
            announcement: 'Mystery Announcement',
            silence: 'Silence for meditation',
            voices: 'Voices',
            offline: 'Download prayers for offline',
            biblePlan: biblePlanText.en.title,
            offlineBible: 'Download the whole Bible',
            keepScreenOn: 'Keep screen on while praying',
            beadVibration: 'Bead vibration',
            beadVibrationDesc: 'One short for each Hail Mary, two for the Our Father, a long one at the end of a decade',
            close: 'CLOSE',
            textSize: 'Text Size',
            normal: 'Normal',
            large: 'Large',
            extraLarge: 'Extra Large',
            lastUpdated: 'Last updated',
            progressTracking: 'Progress Tracking',
            startDateTooltip: 'Started praying mid-year? No problem! Your goals will adjust so you\'re never "behind". Try different dates to see what-if scenarios.',
            dailyRosaryReminder: 'Daily Rosary Reminder',
            reminderDesc: 'Liturgical glow on active cards',
            sacredPrayers: 'Sacred Prayers',
            resetBible: 'Reset Bible in a Year Progress',
            restoreBibleBackup: 'Restore Bible Progress Backup'
        },
        es: {
            title: 'CONFIGURACIÓN',
            general: 'General',
            language: 'Idioma',
            clearProgress: 'Restablecer Rosario y Oraciones',
            progressReset: 'Progreso restablecido. Tu historial está a salvo.',
            restored: 'Todo volvió a ese punto de restauración.',
            restoreUndone: 'Restauración deshecha.',
            restoreNotUndone: 'No se pudo deshacer aquí. Usa Puntos de restauración en Configuración.',
            undo: 'Deshacer',
            resetOptions: 'Opciones de Datos',
            display: 'Pantalla',
            audio: 'Audio',
            speed: 'Velocidad de Reproducción',
            announcement: 'Anuncio del Misterio',
            silence: 'Silencio para meditar',
            voices: 'Voces',
            offline: 'Descargar oraciones sin conexión',
            biblePlan: biblePlanText.es.title,
            offlineBible: 'Descargar toda la Biblia',
            keepScreenOn: 'Mantener la pantalla encendida al rezar',
            beadVibration: 'Vibración en las cuentas',
            beadVibrationDesc: 'Una corta por cada Ave María, dos por el Padre Nuestro, una larga al final de la decena',
            close: 'CERRAR',
            textSize: 'Tamaño de Texto',
            normal: 'Normal',
            large: 'Grande',
            extraLarge: 'Extra Grande',
            lastUpdated: 'Última actualización',
            progressTracking: 'Seguimiento de Progreso',
            startDateTooltip: '¿Empezaste a rezar a mitad de año? ¡No hay problema! Tus metas se ajustarán para que nunca estés "atrasado". Prueba diferentes fechas para ver escenarios hipotéticos.',
            dailyRosaryReminder: 'Recordatorio Diario del Rosario',
            reminderDesc: 'Brillo litúrgico en tarjetas activas',
            sacredPrayers: 'Oraciones Sagradas',
            resetBible: 'Restablecer Progreso Bíblico',
            restoreBibleBackup: 'Restaurar Copia de Seguridad Bíblica'
        }
    };

    const t = translations[language];
    const currentLanguage = language === 'en' ? 'English' : 'Español';

    // Helper function for text size labels
    const getTextSizeLabel = (size: 'normal' | 'large' | 'xl') => {
        switch (size) {
            case 'normal': return language === 'en' ? 'Normal' : 'Normal';
            case 'large': return language === 'en' ? 'Large' : 'Grande';
            case 'xl': return language === 'en' ? 'Extra Large' : 'Extra Grande';
        }
    };

    // Handlers
    const handleReminderToggle = (enabled: boolean) => {
        setRosaryReminder(enabled);
        localStorage.setItem('rosary_reminder_enabled', enabled.toString());
    };

    const handleBeadVibration = (isOn: boolean) => {
        setBeadVibration(isOn);
        // So that it is known at once how it feels
        if (isOn) vibrateFor('decade_hail_mary');
    };

    const handleResetClick = () => {
        if (!showConfirmReset) {
            setShowConfirmReset(true);
            setTimeout(() => setShowConfirmReset(false), 3000);
            return;
        }

        const undo = resetInProgressPrayers();
        setShowConfirmReset(false);
        onClose();
        showToast(t.progressReset, 'success', 10000, { label: t.undo, onClick: undo });
    };

    const handleResetBibleClick = () => {
        if (!showConfirmBibleReset) {
            setShowConfirmBibleReset(true);
            setTimeout(() => setShowConfirmBibleReset(false), 3000);
            return;
        }

        setBibleResetFailed(!resetBibleProgress());
        setHasBibleBackupFlag(hasBibleBackup());
        setShowConfirmBibleReset(false);
        // Optionally don't close so they can see the undo button
    };

    const handleRestoreBibleClick = () => {
        setBibleRestoreFailed(!restoreBibleBackup());
    };

    const handleRestored = (undoId: number) => {
        const undo = () => goBackTo(undoId).then(() => showToast(t.restoreUndone, 'success'), () => showToast(t.restoreNotUndone, 'info', 10000));
        setDataWindow(null);
        onClose();
        showToast(t.restored, 'success', 10000, { label: t.undo, onClick: undo });
    };

    const handleExport = async (save: () => Promise<ExportResult>) => setExportFailed((await save()) === 'failed');

    return (
        <Sheet
            height="full"
            accent="gold"
            className="settings-modal-v2"
            title={t.title}
            closeLabel={t.close}
            closeButton={<Button className="settings-close-button" onClick={onClose}>{t.close}</Button>}
            onClose={onClose}
        >
            <div className="settings-content">
                {/* Sections */}
                <div className="settings-sections">
                    <GeneralSection language={language} onLanguageChange={setLanguage} onResetClick={handleResetClick} showConfirmReset={showConfirmReset} onResetBibleClick={handleResetBibleClick} showConfirmBibleReset={showConfirmBibleReset} hasBibleBackupFlag={hasBibleBackupFlag} onRestoreBibleClick={handleRestoreBibleClick} onExportDataClick={() => handleExport(exportBackup)} onSaveFileClick={canShareBackup() ? () => handleExport(saveBackupFile) : undefined} exportFailed={exportFailed} onImportDataClick={() => setDataWindow('import')} onRestorePointsClick={() => setDataWindow('restore-points')} onPastJourneysClick={() => setDataWindow('past-journeys')} onBiblePlanClick={() => setDataWindow('bible-plan')} biblePlanLabel={biblePlanName(biblePlan, language)} onOfflineBibleClick={() => setDataWindow('offline-bible')} bibleRestoreFailed={bibleRestoreFailed} bibleResetFailed={bibleResetFailed} translations={t} currentLanguage={currentLanguage} />

                    <AISection translations={t} currentLanguage={language} />

                    <ProgressTrackingSection
                        rosaryStartDate={rosaryStartDate}
                        sacredStartDate={sacredStartDate}
                        bibleStartDate={bibleStartDate}
                        onEditClick={() => setShowDateModal(true)}
                        translations={t}
                        language={language}
                    />

                    <DisplaySection
                        fontSize={fontSize}
                        onTextSizeClick={() => setShowTextSizeModal(true)}
                        rosaryReminder={rosaryReminder}
                        onReminderToggle={handleReminderToggle}
                        translations={t}
                        textSizeLabel={getTextSizeLabel(fontSize)}
                    />

                    <AudioSection
                        playbackSpeed={speechRate}
                        onSpeedChange={setSpeechRate}
                        onAnnouncementClick={() => setShowAnnouncementModal(true)}
                        announcementLabel={ANNOUNCEMENTS[language][announcement].name}
                        onSilenceClick={() => setDataWindow('silence')}
                        silenceLabel={silenceName(meditationSilence, language)}
                        onVoicesClick={() => setDataWindow('voices')}
                        voicesLabel={voiceName(prayerVoice, language)}
                        onOfflineClick={() => setDataWindow('offline')}
                        keepScreenOn={keepScreenOn}
                        onKeepScreenOnChange={setKeepScreenOn}
                        beadVibration={beadVibration}
                        onBeadVibrationChange={canVibrate() ? handleBeadVibration : undefined}
                        translations={t}
                    />
                </div>

                {/* Footer */}
                <footer className="settings-footer">
                    <div className="settings-footer-row">
                        {versionInfo && (
                            <button
                                className="settings-version-button"
                                onClick={() => setShowVersionModal(true)}
                                aria-label={language === 'es' ? 'Ver información de la versión' : 'View version information'}
                            >
                                <span className="settings-version-text">
                                    {t.lastUpdated}: {formatDateTime(versionInfo.timestamp, language)}
                                </span>
                                <Info size={16} className="settings-version-icon" />
                            </button>
                        )}
                        {isDebugMode && (
                            <button
                                onClick={() => setDebugOpen(true)}
                                className="settings-debug-button"
                                aria-label="Open Debug Console"
                            >
                                <Bug size={16} />
                            </button>
                        )}
                    </div>
                </footer>
            </div>

            {/* Version Modal */}
            {showVersionModal && versionInfo && (
                <VersionModal
                    versionInfo={versionInfo}
                    onClose={() => setShowVersionModal(false)}
                    language={language}
                />
            )}

            {/* Text Size Modal */}
            {showTextSizeModal && (
                <TextSizeModal
                    onClose={() => setShowTextSizeModal(false)}
                    current={fontSize}
                    onSelect={setFontSize}
                    language={language}
                />
            )}

            {showAnnouncementModal && (
                <AnnouncementModal
                    onClose={() => setShowAnnouncementModal(false)}
                    current={announcement}
                    onSelect={setAnnouncement}
                    language={language}
                />
            )}

            {/* Date Edit Modal */}
            {showDateModal && (
                <DateEditModal
                    onClose={() => setShowDateModal(false)}
                    rosaryStartDate={rosaryStartDate}
                    sacredStartDate={sacredStartDate}
                    bibleStartDate={bibleStartDate}
                    onRosaryDateChange={(date) => {
                        setRosaryStartDateState(date);
                        setRosaryStartDate(date || null);
                    }}
                    onSacredDateChange={(date) => {
                        setSacredStartDateState(date);
                        setSacredStartDate(date || null);
                    }}
                    onBibleDateChange={(date) => {
                        setBibleStartDateState(date);
                        setBibleStartDate(date || null);
                    }}
                    language={language}
                />
            )}

            {/* Windows of their own */}
            {dataWindow === 'silence' && <SilenceModal onClose={() => setDataWindow(null)} current={meditationSilence} onSelect={setMeditationSilence} language={language} />}
            {dataWindow === 'voices' && <VoiceSettings onClose={() => setDataWindow(null)} language={language} />}
            {dataWindow === 'offline' && <OfflineDownloads what="prayers" onClose={() => setDataWindow(null)} language={language} />}
            {dataWindow === 'bible-plan' && <BiblePlanSettings onClose={() => setDataWindow(null)} language={language} />}
            {dataWindow === 'offline-bible' && <OfflineDownloads what="bible" onClose={() => setDataWindow(null)} language={language} />}
            {dataWindow === 'import' && <ImportBackupModal onClose={() => setDataWindow(null)} language={language} />}
            {dataWindow === 'restore-points' && <RestorePoints onClose={() => setDataWindow(null)} onRestored={handleRestored} language={language} />}
            {dataWindow === 'past-journeys' && <PastJourneys onClose={() => setDataWindow(null)} language={language} />}
        </Sheet>
    );
}
