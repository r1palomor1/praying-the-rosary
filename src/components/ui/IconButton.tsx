import type { ButtonHTMLAttributes } from 'react';
import './IconButton.css';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
    /** What a screen reader says, because nothing is written on the button. */
    label: string;
}

/** A round button with only a drawing on it. */
export function IconButton({ label, className = '', type = 'button', ...rest }: IconButtonProps) {
    return <button {...rest} type={type} className={`ui-icon-button ${className}`} aria-label={label} />;
}
