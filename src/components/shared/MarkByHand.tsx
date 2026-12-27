import { useApp } from '../../context/AppContext';
import { ConfirmModal } from '../ConfirmModal';

const TEXTS = {
    en: {
        title: 'Mark this day as complete?',
        message: 'Some readings of this day were not loaded. If you read them in your own Bible, you can mark the day.',
        yes: 'Yes, mark it', no: 'Not yet', close: 'Close',
    },
    es: {
        title: '¿Marcar este día como completado?',
        message: 'Algunas lecturas de este día no se cargaron. Si las leíste en tu propia Biblia, puedes marcar el día.',
        yes: 'Sí, marcarlo', no: 'Todavía no', close: 'Cerrar',
    },
};

interface MarkByHandProps {
    isOpen: boolean;
    onMark: () => void;
    onClose: () => void;
}

/** A day with something missing is never marked by the app itself, only by the person who read it elsewhere. */
export function MarkByHand({ isOpen, onMark, onClose }: MarkByHandProps) {
    const t = TEXTS[useApp().language];
    return (
        <ConfirmModal
            isOpen={isOpen}
            look="primary"
            title={t.title}
            message={t.message}
            confirmText={t.yes}
            cancelText={t.no}
            closeLabel={t.close}
            onConfirm={() => {
                onClose();
                onMark();
            }}
            onCancel={onClose}
        />
    );
}
