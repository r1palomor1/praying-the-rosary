import type { HTMLAttributes } from 'react';
import './Card.css';

/** A piece of a screen or a window that belongs together. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
    return <div {...rest} className={`ui-card ${className}`} />;
}
