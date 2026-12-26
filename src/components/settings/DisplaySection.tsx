import { Type, Bell, ChevronRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { Toggle } from '../ui/Toggle';

interface DisplaySectionProps {
    fontSize: 'normal' | 'large' | 'xl';
    onTextSizeClick: () => void;
    rosaryReminder: boolean;
    onReminderToggle: (enabled: boolean) => void;
    translations: {
        display: string;
        textSize: string;
        dailyRosaryReminder: string;
        reminderDesc: string;
    };
    textSizeLabel: string;
}

export function DisplaySection({
    onTextSizeClick,
    rosaryReminder,
    onReminderToggle,
    translations,
    textSizeLabel
}: DisplaySectionProps) {
    return (
        <section>
            <h2 className="settings-section-header">{translations.display}</h2>
            <Card>
                {/* Text Size */}
                <button className="settings-list-item" onClick={onTextSizeClick}>
                    <div className="settings-item-left">
                        <Type className="settings-icon" size={20} />
                        <span className="settings-item-label">{translations.textSize}</span>
                    </div>
                    <div className="settings-item-right">
                        <span className="settings-item-value">{textSizeLabel}</span>
                        <ChevronRight className="settings-chevron" size={20} />
                    </div>
                </button>

                {/* Daily Reminder Toggle */}
                <label className="settings-list-item">
                    <span className="settings-item-left">
                        <Bell className="settings-icon" size={20} aria-hidden="true" />
                        <span className="settings-item-text">
                            <span className="settings-item-label">{translations.dailyRosaryReminder}</span>
                            <span className="settings-item-desc">{translations.reminderDesc}</span>
                        </span>
                    </span>
                    <Toggle checked={rosaryReminder} onChange={onReminderToggle} />
                </label>
            </Card>
        </section>
    );
}
