import { Fragment, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { AnnouncementPart } from '../../engine/prayerSession';
import type { Announcement, Language } from '../../types';
import type { PrayerFlowEngine, PrayerStep } from '../../utils/prayerFlowEngine';
import type { SacredPrayerStep } from '../../utils/SacredPrayerFlowEngine';
import { IconButton } from '../ui/IconButton';
import { LitanyRow, type HeardInLitany } from './LitanyRow';
import './PrayerWords.css';

/** What both layouts are given: the prayer, and what is being said of it. */
export interface PrayerWordsProps {
    currentStep: PrayerStep | SacredPrayerStep;
    decadeInfo: ReturnType<PrayerFlowEngine['getCurrentDecadeInfo']>;
    language: Language;
    renderTextWithHighlighting: (text: string, sentenceOffset?: number) => ReactNode;
    getSentences: (text: string) => string[];
    /** The row of the Litany that is being said. */
    spokenIndex: number;
    revealedRows: number[];
    announceFruitDuringDecades: boolean;
    onAnnounceFruitToggle: (enabled: boolean) => void;
    /** How much of the mystery is shown. The older player shows and says all of it. */
    announcement?: Announcement;
    /** The part of the announcement that is being said. */
    spokenPart?: AnnouncementPart;
    /** The words of the Litany that a recording says now. */
    heardInLitany?: HeardInLitany | null;
    /** Someone's own intentions, at the prayer of intentions or for this mystery. */
    intentions?: ReactNode;
}

const WORDS = {
    en: { reflection: 'Reflection', fruit: 'Fruit:', repeat: 'Repeat prayer response:', prayForUs: 'Pray for us', fruitOn: 'Enable fruit announcements', fruitOff: 'Disable fruit announcements' },
    es: { reflection: 'Reflexión', fruit: 'Fruto:', repeat: 'Repetir respuesta de oración:', prayForUs: 'Ruega por nosotros', fruitOn: 'Activar anuncios de fruto', fruitOff: 'Desactivar anuncios de fruto' },
};

/** Before the names of Mary, how to answer them is shown once. Only the first of them shows the answer too. */
const FIRST_NAME_OF_MARY = 9;

type Call = { call: string; response?: string };

function Litany({ step, language, spokenIndex, revealedRows, heardInLitany = null }: { step: PrayerStep } & Pick<PrayerWordsProps, 'language' | 'spokenIndex' | 'revealedRows' | 'heardInLitany'>) {
    const t = WORDS[language];
    const { initial_petitions, trinity_invocations, mary_invocations, agnus_dei, closing } = step.litanyData as Record<string, Call[]>;
    const names = mary_invocations.map(({ call, response }, i): Call => ({ call, response: i === 0 ? response || t.prayForUs : undefined }));
    const rows = [...initial_petitions, ...trinity_invocations, ...names, ...agnus_dei, ...closing];
    return (
        <div className="litany-container-new">
            <div className="litany-list-new">
                {rows.map(({ call, response }, row) => revealedRows.includes(row) && (
                    <Fragment key={row}>
                        {row === FIRST_NAME_OF_MARY && (
                            <div className="litany-reminder">({t.repeat} <span className="litany-reminder-highlight">{t.prayForUs}</span>)</div>
                        )}
                        <LitanyRow row={row} call={call} response={response} isSpoken={spokenIndex === row} heard={heardInLitany} />
                    </Fragment>
                ))}
            </div>
        </div>
    );
}

/** The title, the fruit and the text of a prayer. With `isTextHidden`, only the text goes away. */
export function PrayerWords({
    currentStep: step, decadeInfo, language, renderTextWithHighlighting, getSentences, spokenIndex, revealedRows,
    announceFruitDuringDecades, onAnnounceFruitToggle, announcement = 'full', spokenPart = 'reflection', heardInLitany, intentions, isTextHidden,
}: PrayerWordsProps & { isTextHidden: boolean }) {
    const t = WORDS[language];
    const { type, title, text } = step;

    if (type === 'litany_of_loreto' && step.litanyData) {
        return (
            <div className="prayer-words">
                <h2 className="prayer-title">{title}</h2>
                <Litany {...{ step, language, spokenIndex, revealedRows, heardInLitany }} />
            </div>
        );
    }

    const fruit = decadeInfo?.fruit && (
        <p className="prayer-fruit">
            {type === 'decade_hail_mary' && (
                <IconButton label={announceFruitDuringDecades ? t.fruitOff : t.fruitOn} onClick={() => onAnnounceFruitToggle(!announceFruitDuringDecades)}>
                    {announceFruitDuringDecades ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </IconButton>
            )}
            <span>{t.fruit} {decadeInfo.fruit}</span>
        </p>
    );

    // The announced mystery always shows its words: they are its prayer
    if (type === 'decade_announcement') {
        const scripture = announcement === 'short' ? undefined : decadeInfo?.scripture;
        const words = (part: AnnouncementPart, words: string) => <p className="prayer-text">{spokenPart === part ? renderTextWithHighlighting(words) : words}</p>;
        return (
            <div className="prayer-words">
                <h2 className="prayer-title">{scripture?.reference ?? decadeInfo?.title}</h2>
                {fruit}
                {intentions}
                {scripture && words('scripture', scripture.text)}
                {announcement === 'full' && (
                    <>
                        <h3 className="prayer-title">{t.reflection}</h3>
                        {words('reflection', text)}
                    </>
                )}
            </div>
        );
    }

    // The second voice answers in a paragraph of its own
    const hasAnswer = type === 'decade_hail_mary' || type === 'final_hail_mary_intro';
    const [call, answer] = hasAnswer ? text.split('\n\n') : [text];
    return (
        <div className="prayer-words">
            {title && <h2 className="prayer-title">{title}</h2>}
            {fruit}
            {!isTextHidden && (
                <>
                    <p className="prayer-text">{renderTextWithHighlighting(call)}</p>
                    {answer && <p className="prayer-text prayer-answer">{renderTextWithHighlighting(answer, getSentences(call).length)}</p>}
                    {intentions}
                </>
            )}
        </div>
    );
}
