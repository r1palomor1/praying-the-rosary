import { Icon } from '../ui/Icon';

/** The round check on a card of the first screen, a little quieter than the small text beside it. `label` says what it means. */
export function DoneMark({ color, label }: { color: string; label: string }) {
    return (
        <div className="done-mark" style={{
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            border: `1px solid ${color}`,
            borderRadius: '50%',
            width: '28px',
            height: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: 0.7,
        }}>
            <Icon name="done" size={18} strokeWidth={2} color={color} label={label} />
        </div>
    );
}
