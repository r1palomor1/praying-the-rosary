import type { Announcement, Language } from '../../types';

export const ANNOUNCEMENTS: Record<Language, Record<Announcement, { name: string; parts: string }>> = {
    en: {
        short: { name: 'Short', parts: 'Title and fruit' },
        standard: { name: 'Standard', parts: 'Title, Scripture and fruit' },
        full: { name: 'Full', parts: 'Title, Scripture, reflection and fruit' },
    },
    es: {
        short: { name: 'Corto', parts: 'Título y fruto' },
        standard: { name: 'Normal', parts: 'Título, Escritura y fruto' },
        full: { name: 'Completo', parts: 'Título, Escritura, reflexión y fruto' },
    },
};
