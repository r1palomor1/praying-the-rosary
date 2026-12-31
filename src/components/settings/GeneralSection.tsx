import { useState } from 'react';
import { Languages, Database, ChevronRight, ChevronDown, Download, RefreshCw, BookOpen, Trash2, History, Archive, FileDown, CalendarDays } from 'lucide-react';
import { Card } from '../ui/Card';
import { getBibleBackupDate } from '../../hooks/useBibleProgress';
import { BackupReminder } from './BackupReminder';

interface GeneralSectionProps {
    language: 'en' | 'es';
    onLanguageChange: (lang: 'en' | 'es') => void;
    onResetClick: () => void;
    showConfirmReset: boolean;
    onResetBibleClick: () => void;
    showConfirmBibleReset: boolean;
    hasBibleBackupFlag: boolean;
    bibleRestoreFailed: boolean;
    bibleResetFailed: boolean;
    onRestoreBibleClick: () => void;
    onExportDataClick: () => void;
    /** Only where Export opens the share sheet. */
    onSaveFileClick?: () => void;
    exportFailed: boolean;
    onImportDataClick: () => void;
    onRestorePointsClick: () => void;
    onPastJourneysClick: () => void;
    onBiblePlanClick: () => void;
    biblePlanLabel: string;
    onOfflineBibleClick: () => void;
    translations: {
        biblePlan: string;
        general: string;
        language: string;
        offlineBible: string;
        clearProgress: string;
        resetBible: string;
    };
    currentLanguage: string;
}

export function GeneralSection({
    language,
    onLanguageChange,
    onResetClick,
    showConfirmReset,
    onResetBibleClick,
    showConfirmBibleReset,
    hasBibleBackupFlag,
    bibleRestoreFailed,
    bibleResetFailed,
    onRestoreBibleClick,
    onExportDataClick,
    onSaveFileClick,
    exportFailed,
    onImportDataClick,
    onRestorePointsClick,
    onPastJourneysClick,
    onBiblePlanClick,
    biblePlanLabel,
    onOfflineBibleClick,
    translations,
    currentLanguage
}: GeneralSectionProps) {
    const [isExpanded, setIsExpanded] = useState(false);
    const isEs = language === 'es';

    const backupDateIso = getBibleBackupDate();
    let backupDateText = '';
    if (backupDateIso) {
        try {
            const d = new Date(backupDateIso);
            const dateStr = d.toLocaleDateString(isEs ? 'es-ES' : 'en-US', { month: 'short', day: '2-digit', year: 'numeric' });
            backupDateText = isEs ? `( Última copia: ${dateStr} )` : `( Last Backup: ${dateStr} )`;
        } catch (e) {
            console.error(e);
        }
    }

    return (
        <section>
            <h2 className="settings-section-header">{translations.general}</h2>
            <Card>
                {/* Language */}
                <button
                    className="settings-list-item"
                    onClick={() => onLanguageChange(language === 'en' ? 'es' : 'en')}
                    style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                    <div className="settings-item-left">
                        <Languages className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.language}</span>
                    </div>
                    <div className="settings-item-right">
                        <span className="settings-item-value">{currentLanguage}</span>
                    </div>
                </button>

                <button
                    className="settings-list-item"
                    onClick={onBiblePlanClick}
                    style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                    <div className="settings-item-left">
                        <CalendarDays className="settings-icon" size={20} />
                        <span className="settings-item-text">
                            <span className="settings-item-label">{translations.biblePlan}</span>
                            <span className="settings-item-desc">{biblePlanLabel}</span>
                        </span>
                    </div>
                    <div className="settings-item-right">
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>

                <button
                    className="settings-list-item"
                    onClick={onOfflineBibleClick}
                    style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                    <div className="settings-item-left">
                        <BookOpen className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.offlineBible}</span>
                    </div>
                    <div className="settings-item-right">
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>

                {/* Collapsible Data Management Options */}
                <button
                    className="settings-list-item"
                    onClick={() => setIsExpanded(!isExpanded)}
                    style={{ borderBottom: isExpanded ? '1px solid var(--hairline)' : 'none' }}
                >
                    <div className="settings-item-left">
                        <Database className="settings-icon" size={20} />
                        <span className="settings-item-label">{isEs ? 'Gestión de Datos' : 'Data Management'}</span>
                    </div>
                    <div className="settings-item-right">
                        {isExpanded ? (
                            <ChevronDown className="settings-chevron" size={20} />
                        ) : (
                            <ChevronRight className="settings-chevron" size={20} />
                        )}
                    </div>
                </button>

                <BackupReminder onExport={onExportDataClick} language={language} />

                {/* Accordion Content */}
                {isExpanded && (
                    <div style={{ borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px' }}>
                        
                        {/* BACKUP & RESTORE SECTION */}
                        <div style={{ padding: '1.25rem 1rem 0.5rem 1rem' }}>
                            <h3 style={{ color: '#D4AF37', fontSize: '0.70rem', fontWeight: 700, letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                                {isEs ? 'Copia de Seguridad y Restaurar' : 'Backup & Restore'}
                            </h3>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {/* Export Data */}
                            <button
                                className="settings-list-item"
                                onClick={onExportDataClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(212, 175, 55, 0.1)', padding: '10px', borderRadius: '50%', color: '#D4AF37' }}>
                                        <Download size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {isEs ? 'Exportar Datos Espirituales' : 'Export Spiritual Data'}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                            {exportFailed
                                                ? (isEs ? 'No se pudo guardar la copia. Inténtalo otra vez.' : 'The backup could not be saved. Please try again.')
                                                : isEs ? 'Guarda tu progreso en un archivo seguro' : 'Save your app progress to a secure file'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    <ChevronRight className="settings-chevron" size={18} />
                                </div>
                            </button>

                            {/* Save as a file, where Export opens the share sheet */}
                            {onSaveFileClick && (
                                <button
                                    className="settings-list-item"
                                    onClick={onSaveFileClick}
                                    style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                                >
                                    <div className="settings-item-left" style={{ gap: '16px' }}>
                                        <div style={{ backgroundColor: 'rgba(212, 175, 55, 0.1)', padding: '10px', borderRadius: '50%', color: '#D4AF37' }}>
                                            <FileDown size={20} />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                            <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                                {isEs ? 'Guardar como archivo' : 'Save as a file'}
                                            </span>
                                            <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                                {isEs ? 'Guarda la copia en las descargas de este dispositivo' : 'Puts the backup in the downloads of this device'}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                        <ChevronRight className="settings-chevron" size={18} />
                                    </div>
                                </button>
                            )}

                            {/* Import Data */}
                            <button
                                className="settings-list-item"
                                onClick={onImportDataClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(212, 175, 55, 0.1)', padding: '10px', borderRadius: '50%', color: '#D4AF37' }}>
                                        <RefreshCw size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {isEs ? 'Importar Datos' : 'Import Data Backup'}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                            {isEs ? 'Restaura progreso desde un archivo previo' : 'Restore progress from a previously saved file'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    <ChevronRight className="settings-chevron" size={18} />
                                </div>
                            </button>

                            {/* Restore points */}
                            <button
                                className="settings-list-item"
                                onClick={onRestorePointsClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(212, 175, 55, 0.1)', padding: '10px', borderRadius: '50%', color: '#D4AF37' }}>
                                        <History size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {isEs ? 'Puntos de restauración' : 'Restore points'}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                            {isEs ? 'Vuelve a una copia anterior de todo lo que hay en este dispositivo' : 'Go back to an earlier copy of everything on this device'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    <ChevronRight className="settings-chevron" size={18} />
                                </div>
                            </button>

                            {/* Past Bible journeys */}
                            <button
                                className="settings-list-item"
                                onClick={onPastJourneysClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(212, 175, 55, 0.1)', padding: '10px', borderRadius: '50%', color: '#D4AF37' }}>
                                        <Archive size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {isEs ? 'Recorridos anteriores' : 'Past journeys'}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                            {isEs ? 'Recorridos de la Biblia en un Año que puedes continuar' : 'Bible in a Year journeys you can continue'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    <ChevronRight className="settings-chevron" size={18} />
                                </div>
                            </button>

                            {/* Restore Bible Backup (Only if active) */}
                            {hasBibleBackupFlag && (
                                <button
                                    className="settings-list-item"
                                    onClick={onRestoreBibleClick}
                                    style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                                >
                                    <div className="settings-item-left" style={{ gap: '16px' }}>
                                        <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: '10px', borderRadius: '50%', color: '#10B981' }}>
                                            <BookOpen size={20} />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                            <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                                {isEs ? 'Restaurar Progreso Bíblico' : 'Restore Bible Progress'}
                                            </span>
                                            <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', lineHeight: '1.2' }}>
                                                {bibleRestoreFailed
                                                    ? (isEs ? 'No hay suficiente espacio. No se cambió nada.' : 'There is not enough room. Nothing was changed.')
                                                    : isEs ? `Recupera los días de antes de tu último reinicio ${backupDateText}. Tus días actuales se conservan en Recorridos anteriores.` : `Brings back the days from before your last Bible reset ${backupDateText}. Your current days are kept in Past journeys.`}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                        <ChevronRight className="settings-chevron" size={18} />
                                    </div>
                                </button>
                            )}
                        </div>

                        {/* RESET PROGRESS SECTION */}
                        <div style={{ padding: '1.5rem 1rem 0.5rem 1rem' }}>
                            <h3 style={{ color: '#ef4444', fontSize: '0.70rem', fontWeight: 700, letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                                {isEs ? 'Reiniciar Progreso' : 'Reset Progress'}
                            </h3>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {/* Clear Prayer Progress */}
                            <button
                                className="settings-list-item"
                                onClick={onResetClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '10px', borderRadius: '50%', color: '#ef4444' }}>
                                        <Trash2 size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {translations.clearProgress}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', fontStyle: 'italic', lineHeight: '1.2' }}>
                                            {isEs ? 'Borra el progreso parcial activo del Rosario y Oraciones.' : 'Clears active Rosary and Sacred Prayers partial progress.'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    {showConfirmReset ? (
                                        <span className="settings-item-value" style={{ color: '#ef4444', fontWeight: 600, paddingRight: '8px' }}>
                                            {isEs ? '¡Confirmar!' : 'Confirm!'}
                                        </span>
                                    ) : (
                                        <Trash2 className="settings-chevron" size={18} style={{ color: 'rgba(239, 68, 68, 0.6)' }} />
                                    )}
                                </div>
                            </button>

                            {/* Reset Bible in a Year Progress */}
                            <button
                                className="settings-list-item"
                                onClick={onResetBibleClick}
                                style={{ alignItems: 'flex-start', padding: '1rem', borderTop: '1px solid var(--hairline)', borderBottom: 'none' }}
                            >
                                <div className="settings-item-left" style={{ gap: '16px' }}>
                                    <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '10px', borderRadius: '50%', color: '#ef4444' }}>
                                        <BookOpen size={20} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                        <span className="settings-item-label" style={{ fontWeight: 600 }}>
                                            {translations.resetBible}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-quiet)', textAlign: 'left', fontStyle: 'italic', lineHeight: '1.2' }}>
                                            {bibleResetFailed
                                                ? (isEs ? 'No hay suficiente espacio. No se cambió nada.' : 'There is not enough room. Nothing was changed.')
                                                : isEs ? 'Borra el registro bíblico. Se creará un backup automático.' : 'Clears all Bible logs. An automatic backup will be created.'}
                                        </span>
                                    </div>
                                </div>
                                <div className="settings-item-right" style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
                                    {showConfirmBibleReset ? (
                                        <span className="settings-item-value" style={{ color: '#ef4444', fontWeight: 600, paddingRight: '8px' }}>
                                            {isEs ? '¡Confirmar!' : 'Confirm!'}
                                        </span>
                                    ) : (
                                        <Trash2 className="settings-chevron" size={18} style={{ color: 'rgba(239, 68, 68, 0.6)' }} />
                                    )}
                                </div>
                            </button>
                        </div>
                    </div>
                )}
            </Card>
        </section>
    );
}
