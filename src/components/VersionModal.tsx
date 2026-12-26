import type { VersionInfo } from '../utils/version';
import { formatDate, formatDateTime } from '../utils/version';
import { Dialog } from './ui/Dialog';
import './VersionModal.css';

interface VersionModalProps {
    versionInfo: VersionInfo;
    onClose: () => void;
    language: 'en' | 'es';
}

export function VersionModal({ versionInfo, onClose, language }: VersionModalProps) {
    const t = {
        en: {
            title: 'Version Information',
            commitHash: 'Commit Hash',
            commitDate: 'Commit Date',
            commitMessage: 'Commit Message',
            environment: 'Environment',
            lastUpdated: 'Last Updated',
            close: 'Close'
        },
        es: {
            title: 'Información de Versión',
            commitHash: 'Hash de Commit',
            commitDate: 'Fecha de Commit',
            commitMessage: 'Mensaje de Commit',
            environment: 'Entorno',
            lastUpdated: 'Última Actualización',
            close: 'Cerrar'
        }
    }[language];

    return (
        <Dialog className="version-modal" title={t.title} closeLabel={t.close} onClose={onClose}>
            <div className="version-info-grid">
                <div className="version-info-item">
                    <span className="version-info-label">{t.commitHash}:</span>
                    <span className="version-info-value version-hash">{versionInfo.hash}</span>
                </div>

                <div className="version-info-item">
                    <span className="version-info-label">{t.commitDate}:</span>
                    <span className="version-info-value">{formatDate(versionInfo.date)}</span>
                </div>

                <div className="version-info-item">
                    <span className="version-info-label">{t.environment}:</span>
                    <span className={`version-info-value version-env ${versionInfo.environment}`}>
                        {versionInfo.environment}
                    </span>
                </div>

                <div className="version-info-item version-message">
                    <span className="version-info-label">{t.commitMessage}:</span>
                    <span className="version-info-value">{versionInfo.message}</span>
                </div>

                <div className="version-info-item">
                    <span className="version-info-label">{t.lastUpdated}:</span>
                    <span className="version-info-value version-timestamp">
                        {formatDateTime(versionInfo.timestamp, language)}
                    </span>
                </div>
            </div>
        </Dialog>
    );
}
