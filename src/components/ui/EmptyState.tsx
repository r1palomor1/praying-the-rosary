import type { ReactNode } from 'react';
import './EmptyState.css';

interface EmptyStateProps {
    /** A drawing above the words. */
    icon?: ReactNode;
    /** Says what will be here, and how it gets here. */
    children: ReactNode;
    /** A button that helps to begin. */
    action?: ReactNode;
}

/** In place of a list that has nothing in it yet. */
export function EmptyState({ icon, children, action }: EmptyStateProps) {
    return (
        <div className="ui-empty">
            {icon}
            <p>{children}</p>
            {action}
        </div>
    );
}
