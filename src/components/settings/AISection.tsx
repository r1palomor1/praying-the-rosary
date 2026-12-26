import { Sparkles } from 'lucide-react';
import { Card } from '../ui/Card';
import { useAI } from '../../context/AIContext';
import { Toggle } from '../ui/Toggle';

interface AISectionProps {
    translations: any;
    currentLanguage: string;
}

export function AISection({ translations, currentLanguage }: AISectionProps) {
    const { aiEnabled, setAiEnabled } = useAI();
    const isEs = currentLanguage === 'es';

    return (
        <section>
            <h2 className="settings-section-header">
                {translations.aiFeatures || (isEs ? 'Compañero de IA' : 'AI Companion')}
            </h2>

            <Card>
                <label className="settings-list-item">
                    <span className="settings-item-left">
                        <Sparkles className="settings-icon" size={20} aria-hidden="true" />
                        <span className="settings-item-text">
                            <span className="settings-item-label">
                                {translations.aiFeatures || (isEs ? 'Habilitar Compañero' : 'Enable AI Features')}
                            </span>
                            <span className="settings-item-desc">
                                {translations.aiDescription || (isEs
                                    ? 'Proporciona explicaciones utilizando tecnología segura y católica.'
                                    : 'Provides spiritual explanations using safe, Catholic tech.')}
                            </span>
                        </span>
                    </span>
                    <Toggle checked={aiEnabled} onChange={setAiEnabled} />
                </label>
            </Card>
        </section>
    );
}
