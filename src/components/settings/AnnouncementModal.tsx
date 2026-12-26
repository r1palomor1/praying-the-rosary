import type { Announcement, Language } from '../../types';
import { ANNOUNCEMENTS } from './announcementText';
import { ChoiceWindow } from './ChoiceWindow';

interface AnnouncementModalProps {
    onClose: () => void;
    current: Announcement;
    onSelect: (announcement: Announcement) => void;
    language: Language;
}

const TITLE = { en: 'Mystery Announcement', es: 'Anuncio del Misterio' };

/** How much of each mystery is shown and said before its Our Father. */
export function AnnouncementModal({ language, ...rest }: AnnouncementModalProps) {
    const options = (['short', 'standard', 'full'] as const).map((value) => ({ value, name: ANNOUNCEMENTS[language][value].name, about: ANNOUNCEMENTS[language][value].parts }));
    return <ChoiceWindow title={TITLE[language]} options={options} language={language} {...rest} />;
}
