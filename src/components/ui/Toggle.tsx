import './Toggle.css';

interface ToggleProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    /** What a screen reader says. Leave it out inside a <label> with words of its own. */
    label?: string;
    disabled?: boolean;
}

/** Turns something on or off, at once. Put it in a <label> to make the whole line work. */
export function Toggle({ checked, onChange, label, disabled }: ToggleProps) {
    return (
        <input
            type="checkbox"
            role="switch"
            className="ui-toggle"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            aria-label={label}
            disabled={disabled}
        />
    );
}
