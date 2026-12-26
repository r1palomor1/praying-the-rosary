import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    /** What a screen reader says for the X. */
    closeLabel?: string;
    /** `primary` when nothing is taken away. */
    look?: 'danger' | 'primary';
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmModal({
    isOpen,
    title,
    message,
    confirmText,
    cancelText,
    closeLabel = cancelText,
    look = 'danger',
    onConfirm,
    onCancel
}: ConfirmModalProps) {
    if (!isOpen) return null;

    return (
        <Dialog
            size="small"
            className="confirm-modal"
            title={title}
            closeLabel={closeLabel}
            onClose={onCancel}
            footer={(
                <>
                    <Button look="secondary" onClick={onCancel}>{cancelText}</Button>
                    <Button look={look} onClick={onConfirm}>{confirmText}</Button>
                </>
            )}
        >
            <p className="confirm-modal-message">{message}</p>
        </Dialog>
    );
}
