import { memo, useMemo, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { useBiblePlayer } from '../../bible/useBiblePlayer';
import { layOut, type Piece } from '../../bible/verses';
import { useApp } from '../../context/AppContext';
import type { ChapterText } from '../../utils/bibleReadings';
import { Reader } from '../shared/Reader';
import { Button } from '../ui/Button';
import { BibleBar } from './BibleBar';

const WORDS = {
    en: { ask: 'Ask AI about this chapter', readOn: 'Read, on to', read: 'Mark as Read', on: 'On to', done: 'Read' },
    es: { ask: 'Preguntar a la IA sobre este capítulo', readOn: 'Leído, seguir con', read: 'Marcar como leído', on: 'Seguir con', done: 'Leído' },
};

function Pieces({ pieces, withoutFirstNumber }: { pieces: readonly Piece[]; withoutFirstNumber: boolean }) {
    return pieces.map(({ text, part, verse }, index) => (
        <span key={index} data-part={part}>{verse && !(withoutFirstNumber && index === 0) && <sup>{verse}</sup>}{text}</span>
    ));
}

/** The words of a chapter as in a printed Bible: small numbers, the lines of a poem, and a large first letter. */
const Words = memo(function Words({ paragraphs }: Pick<ChapterText, 'paragraphs'>) {
    const page = useMemo(() => layOut(paragraphs), [paragraphs]);
    const first = page.findIndex(({ kind }) => kind !== 'heading');
    return page.map(({ kind, lines }, index) => {
        if (kind === 'heading') return <h3 key={index} className="reader-heading">{lines.map(({ pieces }) => pieces[0].text).join(' ')}</h3>;
        if (kind === 'poetry') return (
            <p key={index} className="reader-poem">
                {lines.map(({ indent, pieces }, line) => (
                    <span key={line} className="reader-line" style={{ '--indent': indent } as CSSProperties}><Pieces pieces={pieces} withoutFirstNumber={false} /></span>
                ))}
            </p>
        );
        const hasInitial = index === first && lines[0]?.pieces[0].verse === '1';
        return <p key={index} className={`reader-prose ${hasInitial ? 'has-initial' : ''}`}><Pieces pieces={lines.flatMap(({ pieces }) => pieces)} withoutFirstNumber={hasInitial} /></p>;
    });
});

interface BibleReaderProps {
    day: number;
    /** All chapters of the day, in their order. */
    chapters: readonly ChapterText[];
    /** The one that is open. */
    title: string;
    onChapter: (title: string) => void;
    /** It was opened at the words that are being read. */
    follows: boolean;
    isRead: (chapter: string) => boolean;
    onRead: (chapter: string) => void;
    /** Starts, pauses or goes on, from this chapter. */
    onListen: () => void;
    /** Undefined when the AI companion is off. */
    onAsk?: () => void;
    onClose: () => void;
}

/** One chapter on a quiet page. While it is read aloud, the page goes along until someone scrolls. */
export function BibleReader({ day, chapters, title, onChapter, follows, isRead, onRead, onListen, onAsk, onClose }: BibleReaderProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const voice = useBiblePlayer();
    const isVoiceHere = voice.status !== 'idle' && voice.day === day;
    const at = chapters.findIndex((one) => one.title === title);
    const chapter = chapters[at];
    const next = chapters.slice(at + 1).find((one) => !isRead(one.title)) ?? chapters.find((one) => one.title !== title && !isRead(one.title));

    if (!chapter) return null;
    return (
        <Reader
            className="bible-reader"
            title={title}
            text={title}
            onText={onChapter}
            spoken={isVoiceHere ? voice.chapter : null}
            part={voice.part}
            isPlaying={voice.status === 'playing' && voice.day === day}
            follows={follows}
            onListen={onListen}
            ask={t.ask}
            onAsk={onAsk}
            onClose={onClose}
            bar={isVoiceHere ? (follow) => <BibleBar isInReader onOpen={follow} /> : null}
        >
            {(open) => (
                <>
                    <Words paragraphs={chapter.paragraphs} />
                    <div className="reader-end">
                        <Button onClick={() => {
                            onRead(title);
                            if (next) open(next.title);
                            else onClose();
                        }}
                        >
                            <Check size={18} />
                            {isRead(title) ? (next ? `${t.on} ${next.title}` : t.done) : next ? `${t.readOn} ${next.title}` : t.read}
                        </Button>
                    </div>
                </>
            )}
        </Reader>
    );
}
