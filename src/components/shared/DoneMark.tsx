import { Icon } from '../ui/Icon';

/** The round check on a card of the first screen. `label` says what it means. */
export function DoneMark({ color, label }: { color: string; label: string }) {
    return (
        <div style={{
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            border: `1px solid ${color}`,
            borderRadius: '50%',
            width: '28px',
            height: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 10px ${color}30`,
        }}>
            <Icon name="done" size={18} strokeWidth={2.5} color={color} label={label} />
        </div>
    );
}
