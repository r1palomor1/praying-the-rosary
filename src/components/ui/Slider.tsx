import type { CSSProperties } from 'react';
import './Slider.css';

interface SliderProps {
    /** What a screen reader says. */
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
    /** The value in words, such as "95%". */
    valueText?: string;
    className?: string;
    disabled?: boolean;
}

export function Slider({ label, value, min, max, step, onChange, valueText, className = '', disabled }: SliderProps) {
    return (
        <input
            type="range"
            className={`ui-slider ${className}`}
            style={{ '--filled': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
            aria-label={label}
            aria-valuetext={valueText}
            {...{ value, min, max, step, disabled }}
            onChange={(event) => onChange(parseFloat(event.target.value))}
        />
    );
}
