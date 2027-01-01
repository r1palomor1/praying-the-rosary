import { RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';
import './MissingText.css';

const TEXTS = {
    en: { again: 'Try again', loading: 'Loading...' },
    es: { again: 'Intentar de nuevo', loading: 'Cargando...' },
};

interface MissingTextProps {
    /** Which text it is, such as "Genesis 2". */
    name?: string;
    message: string;
    onRetry: () => void;
    isLoading?: boolean;
    /** Where else the text can be read. */
    link?: { name: string; url: string };
}

/** In the place of a text that could not be loaded. There is nothing to play and nothing to mark here. */
export function MissingText({ name, message, onRetry, isLoading = false, link }: MissingTextProps) {
    const { language } = useApp();
    const t = TEXTS[language];
    return (
        <div className="missing-text" role="status">
            {name && <p className="missing-text-name">{name}</p>}
            <p className="missing-text-message">{message}</p>
            <div className="missing-text-ways">
                <Button look="secondary" onClick={onRetry} disabled={isLoading}>
                    <RotateCcw size={16} />{isLoading ? t.loading : t.again}
                </Button>
                {link && <a href={link.url} target="_blank" rel="noopener noreferrer">{link.name}</a>}
            </div>
        </div>
    );
}
