import type { ReactNode } from 'react';
import './ProgressRing.css';

interface ProgressRingProps {
    /** From 0 to 1. */
    value: number;
    /** What a screen reader says, such as "Day 42 of 365". */
    label: string;
    size?: number;
    /** In the middle of the ring. */
    children?: ReactNode;
}

const RADIUS = 44;
const AROUND = 2 * Math.PI * RADIUS;

/** How much of something is done, as a ring that closes. */
export function ProgressRing({ value, label, size = 64, children }: ProgressRingProps) {
    const done = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    return (
        <div className="ui-ring" role="img" aria-label={label} style={{ width: size, height: size }}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle className="ui-ring-line" cx="50" cy="50" r={RADIUS} />
                {done > 0 && <circle className="ui-ring-done" cx="50" cy="50" r={RADIUS} strokeDasharray={AROUND} strokeDashoffset={AROUND * (1 - done)} />}
            </svg>
            {children && <span aria-hidden="true">{children}</span>}
        </div>
    );
}
