import type { ButtonHTMLAttributes, Ref } from 'react';
import './Button.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    /** `primary` for the one thing most people want, `danger` for what takes something away. */
    look?: 'primary' | 'secondary' | 'quiet' | 'danger';
    /** As wide as the place it is in. */
    wide?: boolean;
    ref?: Ref<HTMLButtonElement>;
}

export function Button({ look = 'primary', wide = false, className = '', type = 'button', ...rest }: ButtonProps) {
    return <button {...rest} type={type} className={`ui-button ui-button-${look} ${wide ? 'ui-button-wide' : ''} ${className}`} />;
}
