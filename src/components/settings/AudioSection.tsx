import { ChevronRight, Download, Gauge, Hourglass, MonitorSmartphone, ScrollText, Users, Vibrate } from 'lucide-react';
import { Card } from '../ui/Card';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';

interface AudioSectionProps {
    playbackSpeed: number;
    onSpeedChange: (speed: number) => void;
    onAnnouncementClick: () => void;
    announcementLabel: string;
    onSilenceClick: () => void;
    silenceLabel: string;
    onVoicesClick: () => void;
    voicesLabel: string;
    onOfflineClick: () => void;
    keepScreenOn: boolean;
    onKeepScreenOnChange: (keep: boolean) => void;
    beadVibration: boolean;
    /** Undefined where the device cannot vibrate. */
    onBeadVibrationChange?: (isOn: boolean) => void;
    translations: {
        audio: string;
        speed: string;
        announcement: string;
        silence: string;
        voices: string;
        offline: string;
        keepScreenOn: string;
        beadVibration: string;
        beadVibrationDesc: string;
    };
}

export function AudioSection({
    playbackSpeed,
    onSpeedChange,
    onAnnouncementClick,
    announcementLabel,
    onSilenceClick,
    silenceLabel,
    onVoicesClick,
    voicesLabel,
    onOfflineClick,
    keepScreenOn,
    onKeepScreenOnChange,
    beadVibration,
    onBeadVibrationChange,
    translations
}: AudioSectionProps) {
    return (
        <section>
            <h2 className="settings-section-header">
                {translations.audio}
            </h2>
            <Card className="settings-audio-card">
                <div className="settings-audio-header">
                    <div className="settings-item-left">
                        <Gauge className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.speed}</span>
                    </div>
                    <span className="settings-speed-value">{Math.round(playbackSpeed * 100)}%</span>
                </div>
                <Slider
                    className="settings-speed-slider"
                    label={translations.speed}
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={playbackSpeed}
                    valueText={`${Math.round(playbackSpeed * 100)}%`}
                    onChange={onSpeedChange}
                />
            </Card>
            <Card className="settings-announcement-card">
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
                <button className="settings-list-item" onClick={onSilenceClick}>
                    <div className="settings-item-left">
                        <Hourglass className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.silence}</span>
                    </div>
                    <div className="settings-item-right">
                        <span className="settings-item-value">{silenceLabel}</span>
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
                <label className="settings-list-item">
                    <span className="settings-item-left">
                        <MonitorSmartphone className="settings-icon" size={20} aria-hidden="true" />
                        <span className="settings-item-label">{translations.keepScreenOn}</span>
                    </span>
                    <Toggle checked={keepScreenOn} onChange={onKeepScreenOnChange} />
                </label>
                {onBeadVibrationChange && (
                    <label className="settings-list-item">
                        <span className="settings-item-left">
                            <Vibrate className="settings-icon" size={20} aria-hidden="true" />
                            <span className="settings-item-text">
                                <span className="settings-item-label">{translations.beadVibration}</span>
                                <span className="settings-item-desc">{translations.beadVibrationDesc}</span>
                            </span>
                        </span>
                        <Toggle checked={beadVibration} onChange={onBeadVibrationChange} />
                    </label>
                )}
            </Card>
        </section>
    );
}
