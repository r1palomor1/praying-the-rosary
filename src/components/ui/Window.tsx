import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type SyntheticEvent } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../../navigation/useBack';
import { IconButton } from './IconButton';
import { ScreenHeader } from './ScreenHeader';
import { canBeModal, showInFront } from './windowLayer';
import './Window.css';

export interface WindowProps {
    title: ReactNode;
    /** What a screen reader says for the X. */
    closeLabel: string;
    onClose: () => void;
    /** Another button in place of the X. */
    closeButton?: ReactNode;
    /** Something is being stored: the window stays open. */
    isBusy?: boolean;
    /** A tap beside the window does not close it. For windows where someone enters something. */
    staysOpen?: boolean;
    /** Which step is shown. Each one starts at the top. */
    step?: string;
    /** Below the title, and always in view. */
    bar?: ReactNode;
    /** Below the content, and always in view. */
    footer?: ReactNode;
    /** Without it, the window has the accent of the screen it is on. */
    accent?: 'gold' | 'bible';
    className?: string;
    children: ReactNode;
}

/** What Dialog and Sheet have in common. Draw it only while it is open: it opens and closes with that. */
export function Window({ title, closeLabel, onClose, closeButton, isBusy = false, staysOpen = false, step, bar, footer, accent, className = '', children }: WindowProps) {
    useBackToClose(true, onClose, isBusy);
    const titleId = useId();
    const element = useRef<HTMLDialogElement>(null);
    const body = useRef<HTMLDivElement>(null);
    const pressedBeside = useRef(false);

    useLayoutEffect(() => {
        if (!element.current) return;
        const close = showInFront(element.current);
        // The text gets the focus, so that the keys for scrolling work. The X would get a ring around it.
        body.current?.focus({ preventScroll: true });
        // Safari before 16 does not know `overflow: clip`, and has now scrolled to a panel that is still sliding in
        element.current.scrollTop = 0;
        return close;
    }, []);

    useEffect(() => { body.current?.scrollTo?.({ top: 0 }); }, [step]);

    /** Escape, and the Back button where the browser gives it to the window. A file picker inside the window sends this event too. */
    const handleCancel = (event: SyntheticEvent) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!isBusy) onClose();
    };
    /** The browser can also close the window without asking. */
    const handleClosed = (event: SyntheticEvent<HTMLDialogElement>) => {
        const { currentTarget } = event;
        if (event.target !== currentTarget || currentTarget.open) return;
        if (isBusy) currentTarget.showModal();
        else onClose();
    };

    return (
        <dialog
            ref={element}
            className={`ui-window ${className}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-accent={accent}
            onCancel={handleCancel}
            onClose={handleClosed}
            onKeyDown={(event) => { if (!canBeModal && event.key === 'Escape' && !isBusy) onClose(); }}
            onPointerDown={(event) => { pressedBeside.current = event.target === event.currentTarget; }}
            onClick={(event) => { if (pressedBeside.current && event.target === event.currentTarget && !staysOpen && !isBusy) onClose(); }}
        >
            <div className="ui-window-panel">
                <ScreenHeader
                    level={2}
                    title={title}
                    titleId={titleId}
                    end={closeButton ?? <IconButton label={closeLabel} onClick={onClose} disabled={isBusy}><X size={24} /></IconButton>}
                />
                {bar && <div className="ui-window-bar">{bar}</div>}
                <div className="ui-window-body" ref={body} tabIndex={-1}>{children}</div>
                {footer && <footer className="ui-window-footer">{footer}</footer>}
            </div>
        </dialog>
    );
}
