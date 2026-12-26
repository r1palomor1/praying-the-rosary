import type { Language } from '../../types';
import { ChoiceWindow } from './ChoiceWindow';

type TextSize = 'normal' | 'large' | 'xl';

interface TextSizeModalProps {
    onClose: () => void;
    current: TextSize;
    onSelect: (size: TextSize) => void;
    language: Language;
}

const TEXT = {
    en: { title: 'Text Size', sizes: { normal: 'Normal', large: 'Large', xl: 'Extra Large' } },
    es: { title: 'Tamaño de Texto', sizes: { normal: 'Normal', large: 'Grande', xl: 'Extra Grande' } },
};

export function TextSizeModal({ language, ...rest }: TextSizeModalProps) {
    const t = TEXT[language];
    const options = (['normal', 'large', 'xl'] as const).map((value) => ({ value, name: t.sizes[value] }));
    return <ChoiceWindow title={t.title} options={options} language={language} {...rest} />;
}
