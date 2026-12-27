import type { Language, MeditationSilence } from '../../types';
import { MEDITATION_SILENCES } from '../../utils/storage';
import { ChoiceWindow } from './ChoiceWindow';
import { silenceName } from './silenceText';

interface SilenceModalProps {
    onClose: () => void;
    current: MeditationSilence;
    onSelect: (seconds: MeditationSilence) => void;
    language: Language;
}

const TITLE = { en: 'Silence for meditation', es: 'Silencio para meditar' };
const ABOUT = {
    en: { none: 'The Our Father follows at once', some: 'After each mystery is announced' },
    es: { none: 'El Padre Nuestro sigue enseguida', some: 'Después de anunciar cada misterio' },
};

/** How long the voice is silent after a mystery was announced. */
export function SilenceModal({ language, current, onSelect, onClose }: SilenceModalProps) {
    const options = MEDITATION_SILENCES.map((seconds) => ({ value: `${seconds}`, name: silenceName(seconds, language), about: seconds === 0 ? ABOUT[language].none : ABOUT[language].some }));
    return (
        <ChoiceWindow
            title={TITLE[language]}
            options={options}
            current={`${current}`}
            onSelect={(value) => onSelect(MEDITATION_SILENCES.find((seconds) => `${seconds}` === value) ?? 0)}
            onClose={onClose}
            language={language}
        />
    );
}
