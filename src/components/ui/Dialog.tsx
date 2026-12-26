import { Window, type WindowProps } from './Window';
import './Dialog.css';

interface DialogProps extends WindowProps {
    size?: 'small' | 'medium' | 'large';
}

/** A window in the middle of the screen: a question, a choice, or one thing to look at. */
export function Dialog({ size = 'medium', className = '', ...rest }: DialogProps) {
    return <Window {...rest} className={`ui-dialog-${size} ${className}`} />;
}
