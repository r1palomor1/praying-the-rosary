import { memo } from 'react';
import { Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Part } from '../../readings/parts';
import { layOutReading } from '../../readings/textOfReading';
import { useReadingsPlayer } from '../../readings/useReadingMarks';
import type { Language } from '../../types';
import { hasWords } from '../../utils/bibleReadings';
import { formatCitation } from '../../utils/textSanitizer';
import { Reader } from '../shared/Reader';
import { Button } from '../ui/Button';
import { ReadingsBar } from './ReadingsBar';
import './PartReader.css';

const WORDS = {
    en: { ask: 'Ask AI about this reading', or: 'Or', readOn: 'Read, on to', read: 'Mark as Read', on: 'On to', done: 'Read' },
    es: { ask: 'Preguntar a la IA sobre esta lectura', or: 'O bien', readOn: 'Leído, seguir con', read: 'Marcar como leído', on: 'Seguir con', done: 'Leído' },
};

/** Lines as they come from the source: the short ones of a psalm, or whole paragraphs. */
const Words = memo(function Words({ text, language, isSilent = false }: { text: string; language: Language; isSilent?: boolean }) {
    const lines = layOutReading(text, language);
    const isProse = lines.some(({ pieces }) => pieces.reduce((length, piece) => length + piece.text.length, 0) > 110);
    return lines.map(({ isResponse, pieces }, index) => (
        <p key={index} className={isResponse ? 'part-response' : isProse ? 'reader-prose' : 'part-line'}>
            {pieces.map((piece, at) => <span key={at} data-part={isSilent ? undefined : piece.part}>{piece.text}{at < pieces.length - 1 && ' '}</span>)}
        </p>
    ));
});

interface PartReaderProps {
    date: string;
    parts: readonly Part[];
    /** The id of the one that is open. */
    id: string;
    onPart: (id: string) => void;
    follows: boolean;
    isRead: (id: string) => boolean;
    onRead: (id: string) => void;
    onListen: () => void;
    onAsk?: () => void;
    onClose: () => void;
}

/** One reading of the Mass, or the words of the Popes, on a quiet page. */
export function PartReader({ date, parts, id, onPart, follows, isRead, onRead, onListen, onAsk, onClose }: PartReaderProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const voice = useReadingsPlayer();
    const isVoiceHere = voice.status !== 'idle' && voice.date === date;
    const there = parts.filter(({ text }) => hasWords(text));
    const at = there.findIndex((one) => one.id === id);
    const part = there[at];
    const next = there.slice(at + 1).find((one) => !isRead(one.id)) ?? there.find((one) => one.id !== id && !isRead(one.id));

    if (!part) return null;
    const citation = part.citation && formatCitation(part.citation, language);
    return (
        <Reader
            className="part-reader"
            title={citation || part.title}
            text={id}
            onText={onPart}
            spoken={isVoiceHere ? voice.part?.id ?? null : null}
            part={voice.piece}
            isPlaying={voice.status === 'playing' && voice.date === date}
            follows={follows}
            onListen={onListen}
            ask={t.ask}
            onAsk={onAsk}
            onClose={onClose}
            bar={isVoiceHere ? (follow) => <ReadingsBar isInReader onOpen={follow} /> : null}
        >
            {(open) => (
                <>
                    {citation && <h3 className="reader-heading">{part.title}</h3>}
                    <Words text={part.text} language={language} />
                    {part.alternatives.map(({ citation: other, text }, index) => (
                        <details key={index} className="part-other">
                            <summary>{[t.or, other && formatCitation(other, language)].filter(Boolean).join(': ')}</summary>
                            <Words text={text} language={language} isSilent />
                        </details>
                    ))}
                    <div className="reader-end">
                        <Button onClick={() => {
                            onRead(id);
                            if (next) open(next.id);
                            else onClose();
                        }}
                        >
                            <Check size={18} />
                            {isRead(id) ? (next ? `${t.on} ${next.title}` : t.done) : next ? `${t.readOn} ${next.title}` : t.read}
                        </Button>
                    </div>
                </>
            )}
        </Reader>
    );
}
