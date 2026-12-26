import type { ReactNode } from 'react';
import './SegmentedControl.css';

interface SegmentedControlProps<Value extends string> {
    /** What is chosen here, for a screen reader. */
    label: string;
    options: readonly { value: Value; name: ReactNode }[];
    value: Value;
    onChange: (value: Value) => void;
}

/** Two to four choices next to each other, of which one is chosen. */
export function SegmentedControl<Value extends string>({ label, options, value, onChange }: SegmentedControlProps<Value>) {
    return (
        <div className="ui-segments" role="group" aria-label={label}>
            {options.map((option) => (
                <button key={option.value} type="button" className="ui-segment" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
                    {option.name}
                </button>
            ))}
        </div>
    );
}
