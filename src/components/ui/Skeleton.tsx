import './Skeleton.css';

interface SkeletonProps {
    /** What a screen reader says, such as "Loading". */
    label: string;
    lines?: number;
}

/** Grey lines in place of words that are on their way. */
export function Skeleton({ label, lines = 3 }: SkeletonProps) {
    return (
        <div className="ui-skeleton" role="status">
            <span className="ui-skeleton-label">{label}</span>
            {Array.from({ length: lines }, (_, line) => <span key={line} className="ui-skeleton-line" />)}
        </div>
    );
}
