import { ChevronRight, Download, Gauge, MonitorSmartphone, ScrollText, Users } from 'lucide-react';

interface AudioSectionProps {
    playbackSpeed: number;
    onSpeedChange: (speed: number) => void;
    onAnnouncementClick: () => void;
    announcementLabel: string;
    onVoicesClick: () => void;
    voicesLabel: string;
    onOfflineClick: () => void;
    keepScreenOn: boolean;
    onKeepScreenOnChange: (keep: boolean) => void;
    translations: {
        audio: string;
        speed: string;
        announcement: string;
        voices: string;
        offline: string;
        keepScreenOn: string;
    };
}

export function AudioSection({
    playbackSpeed,
    onSpeedChange,
    onAnnouncementClick,
    announcementLabel,
    onVoicesClick,
    voicesLabel,
    onOfflineClick,
    keepScreenOn,
    onKeepScreenOnChange,
    translations
}: AudioSectionProps) {
    return (
        <section>
            <h2 className="settings-section-header">
                {translations.audio}
            </h2>
            <div className="settings-card settings-audio-card">
                <div className="settings-audio-header">
                    <div className="settings-item-left">
                        <Gauge className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.speed}</span>
                    </div>
                    <span className="settings-speed-value">{Math.round(playbackSpeed * 100)}%</span>
                </div>
                <input
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    value={playbackSpeed}
                    onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
                    className="settings-speed-slider"
                />
            </div>
            <div className="settings-card settings-announcement-card">
                <button className="settings-list-item" onClick={onAnnouncementClick}>
                    <div className="settings-item-left">
                        <ScrollText className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.announcement}</span>
                    </div>
                    <div className="settings-item-right">
                        <span className="settings-item-value">{announcementLabel}</span>
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>
                <button className="settings-list-item" onClick={onVoicesClick}>
                    <div className="settings-item-left">
                        <Users className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.voices}</span>
                    </div>
                    <div className="settings-item-right">
                        <span className="settings-item-value">{voicesLabel}</span>
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>
                <button className="settings-list-item" onClick={onOfflineClick}>
                    <div className="settings-item-left">
                        <Download className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.offline}</span>
                    </div>
                    <div className="settings-item-right">
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>
                <div className="settings-list-item settings-toggle-item">
                    <div className="settings-item-left">
                        <MonitorSmartphone className="settings-icon" size={20} />
                        <span className="settings-item-label" id="keep-screen-on">{translations.keepScreenOn}</span>
                    </div>
                    <div className="settings-item-right">
                        <label className="settings-toggle">
                            <input
                                type="checkbox"
                                checked={keepScreenOn}
                                onChange={(e) => onKeepScreenOnChange(e.target.checked)}
                                className="settings-toggle-input"
                                aria-labelledby="keep-screen-on"
                            />
                            <span className="settings-toggle-slider"></span>
                        </label>
                    </div>
                </div>
            </div>
        </section>
    );
}
