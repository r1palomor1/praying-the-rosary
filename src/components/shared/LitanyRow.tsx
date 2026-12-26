import type { SpokenPart } from '../../engine/prayerSession';
import './Litany.css';

/** What a recording says in the present row. With the voice of the phone this is not known. */
export interface HeardInLitany {
    voice: 'female' | 'male';
    /** Null for a moment, before it is heard. */
    part: SpokenPart | null;
}

interface LitanyRowProps {
    row: number;
    call: string;
    /** Left out where only the call is shown. */
    response?: string;
    isSpoken: boolean;
    heard: HeardInLitany | null;
}

const marked = (text: string, part: SpokenPart | null) => part && (
    <>{text.slice(0, part.from)}<span className="highlighted-sentence">{text.slice(part.from, part.to)}</span>{text.slice(part.to)}</>
);

/**
 * One row of the Litany. The whole row is marked while it is said, because the
 * voice of the phone does not tell more. With a recording, the words that are
 * heard are marked instead. Where the answer is not shown, the call stays marked.
 */
export function LitanyRow({ row, call, response, isSpoken, heard }: LitanyRowProps) {
    const isExact = isSpoken && heard !== null;
    const callPart = !isExact ? null : response === undefined ? { from: 0, to: call.length } : heard.voice === 'female' ? heard.part : null;
    const responsePart = isExact && heard.voice === 'male' ? heard.part : null;
    return (
        <div className={`litany-row-new litany-row-fade-in ${row % 2 === 0 ? 'litany-row-highlight' : ''} ${isExact ? 'litany-row-exact' : isSpoken ? 'litany-row-active' : ''}`}>
            <div className="litany-call-new">{marked(call, callPart) ?? call}</div>
            {response !== undefined && <div className="litany-response-new">{marked(response, responsePart) ?? response}</div>}
        </div>
    );
}
