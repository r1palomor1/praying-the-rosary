import type { ReactNode } from 'react';
import './ScreenHeader.css';

interface ScreenHeaderProps {
    title: ReactNode;
    /** For a window, which takes its name from its title. */
    titleId?: string;
    level?: 1 | 2;
    /** Before the title, such as a Home button. The title is then in the middle. */
    start?: ReactNode;
    /** After the title. */
    end?: ReactNode;
}

/** The title of a screen or a window, with the buttons that belong to all of it. */
export function ScreenHeader({ title, titleId, level = 1, start, end }: ScreenHeaderProps) {
    const Heading = level === 1 ? 'h1' : 'h2';
    return (
        <header className={`ui-screen-header ${start ? 'ui-screen-header-centred' : ''}`}>
            {start && <div className="ui-screen-header-buttons">{start}</div>}
            <Heading id={titleId} className="ui-screen-title">{title}</Heading>
            {end && <div className="ui-screen-header-buttons">{end}</div>}
        </header>
    );
}
