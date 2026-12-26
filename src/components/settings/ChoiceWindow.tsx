import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { Language } from '../../types';
import { Dialog } from '../ui/Dialog';

interface ChoiceWindowProps<Value extends string> {
    title: string;
    options: readonly { value: Value; name: string; about?: ReactNode }[];
    current: Value;
    onSelect: (value: Value) => void;
    onClose: () => void;
    language: Language;
}

/** Choose one of a few. A tap chooses it and closes the window. */
export function ChoiceWindow<Value extends string>({ title, options, current, onSelect, onClose, language }: ChoiceWindowProps<Value>) {
    return (
        <Dialog size="small" className="settings-picker" title={title} closeLabel={language === 'es' ? 'Cerrar' : 'Close'} onClose={onClose}>
            {options.map(({ value, name, about }) => (
                <button
                    key={value}
                    type="button"
                    className="settings-picker-option"
                    aria-pressed={current === value}
                    onClick={() => {
                        onSelect(value);
                        onClose();
                    }}
                >
                    <span className="settings-item-text">
                        <span>{name}</span>
                        {about && <span className="settings-item-desc">{about}</span>}
                    </span>
                    {current === value && <Check size={22} aria-hidden="true" />}
                </button>
            ))}
        </Dialog>
    );
}
