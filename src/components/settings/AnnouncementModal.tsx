import { X } from 'lucide-react';
import type { Announcement, Language } from '../../types';
import { ANNOUNCEMENTS } from './announcementText';

interface AnnouncementModalProps {
    onClose: () => void;
    current: Announcement;
    onSelect: (announcement: Announcement) => void;
    language: Language;
}

const TEXT = {
    en: { title: 'Mystery Announcement', close: 'Close' },
    es: { title: 'Anuncio del Misterio', close: 'Cerrar' },
};

/** How much of each mystery is shown and said before its Our Father. */
export function AnnouncementModal({ onClose, current, onSelect, language }: AnnouncementModalProps) {
    const t = TEXT[language];
    return (
        <div className="settings-modal-overlay" onClick={onClose}>
            <div className="settings-picker-modal" onClick={(e) => e.stopPropagation()}>
                <div className="settings-picker-header">
                    <h2 className="settings-picker-title">{t.title}</h2>
                    <button className="settings-picker-close" onClick={onClose} aria-label={t.close}>
                        <X size={24} />
                    </button>
                </div>
                <div className="settings-picker-options">
                    {(['short', 'standard', 'full'] as const).map((value) => (
                        <button
                            key={value}
                            className={`settings-picker-option ${current === value ? 'active' : ''}`}
                            onClick={() => {
                                onSelect(value);
                                onClose();
                            }}
                        >
                            <span className="settings-item-text">
                                <span>{ANNOUNCEMENTS[language][value].name}</span>
                                <span className="settings-item-desc">{ANNOUNCEMENTS[language][value].parts}</span>
                            </span>
                            {current === value && <span className="settings-picker-check">✓</span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
