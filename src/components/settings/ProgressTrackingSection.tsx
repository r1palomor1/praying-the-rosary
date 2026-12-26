
import { useState } from 'react';
import { Info } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { IconButton } from '../ui/IconButton';

interface ProgressTrackingSectionProps {
    rosaryStartDate: string;
    sacredStartDate: string;
    bibleStartDate: string;
    onEditClick: () => void;
    translations: {
        progressTracking: string;
        startDateTooltip: string;
        sacredPrayers: string;
        [key: string]: string;
    };
    language: 'en' | 'es';
}

export function ProgressTrackingSection({
    rosaryStartDate,
    sacredStartDate,
    bibleStartDate,
    onEditClick,
    translations,
    language
}: ProgressTrackingSectionProps) {
    const [showTooltip, setShowTooltip] = useState(false);

    // Format date for display
    const formatDate = (dateStr: string) => {
        if (!dateStr) return language === 'es' ? 'Hoy' : 'Today';

        // Parse as UTC to avoid timezone issues
        const [year, month, day] = dateStr.split('-').map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));

        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthName = monthNames[date.getUTCMonth()];
        const dayNum = String(date.getUTCDate()).padStart(2, '0');
        const yearNum = date.getUTCFullYear();

        return `${monthName} ${dayNum}, ${yearNum}`;
    };

    const today = language === 'es' ? 'Hoy' : 'Today';
    const rosaryDisplay = formatDate(rosaryStartDate);
    const sacredDisplay = formatDate(sacredStartDate);
    const bibleDisplay = formatDate(bibleStartDate);

    const rosaryLabel = language === 'es' ? 'Rosario' : 'Rosary';
    const bibleLabel = language === 'es' ? 'Biblia en un Año' : 'Bible in a Year';
    const sacredLabel = translations.sacredPrayers || (language === 'es' ? 'Oraciones Sagradas' : 'Sacred Prayers');

    return (
        <section>
            <h2 className="settings-section-header">
                {translations.progressTracking}
                <IconButton label={language === 'es' ? 'Información' : 'Info'} aria-expanded={showTooltip} onClick={() => setShowTooltip(!showTooltip)}>
                    <Info size={16} />
                </IconButton>
            </h2>
            {showTooltip && <p className="settings-explanation">{translations.startDateTooltip}</p>}
            <Card className="settings-progress-card">
                <dl>
                    {[[rosaryLabel, rosaryDisplay], [sacredLabel, sacredDisplay], [bibleLabel, bibleDisplay]].map(([name, since]) => (
                        <div key={name}>
                            <dt>{name}:</dt>
                            <dd>{since} — {today}</dd>
                        </div>
                    ))}
                </dl>
                <Button look="secondary" className="settings-edit-button" onClick={onEditClick}>
                    {language === 'es' ? 'EDITAR' : 'EDIT'}
                </Button>
            </Card>
        </section>
    );
}
