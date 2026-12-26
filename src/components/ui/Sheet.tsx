import { Window, type WindowProps } from './Window';
import './Sheet.css';

interface SheetProps extends WindowProps {
    /** `tall` leaves a little of the page in view, `full` covers it. Without it, as high as the content. */
    height?: 'content' | 'tall' | 'full';
}

/** A window from the bottom of the screen, where the thumb is. On wide screens it is in the middle. */
export function Sheet({ height = 'content', className = '', ...rest }: SheetProps) {
    return <Window {...rest} className={`ui-sheet ui-sheet-${height} ${className}`} />;
}
