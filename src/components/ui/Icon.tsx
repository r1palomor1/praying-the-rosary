import { ArrowRightFromLine, Book, BookOpen, Check, Flag, House, HouseHeart, Sparkles, createLucideIcon, type LucideIcon } from 'lucide-react';
import './Icon.css';

/** The four that lucide does not have, or not as this app needs them. Drawn as its own icons are: 24 by 24, in lines. */
const Rosary = createLucideIcon('rosary', [
    ['path', { d: 'M12 14.2C5.2 12 4.5 2.2 12 2.2s6.8 9.8 0 12Z', pathLength: '14', strokeDasharray: '0 1', key: 'beads' }],
    ['path', { d: 'M12 16.8V22M10.3 18.4h3.4', key: 'cross' }],
]);
const Church = createLucideIcon('church', [
    ['path', { d: 'M12 2v5M10 4h4', key: 'cross' }],
    ['path', { d: 'M7.5 21V11L12 7l4.5 4v10', key: 'nave' }],
    ['path', { d: 'M7.5 13.5 3 16.5V21h18v-4.5l-4.5-3', key: 'aisles' }],
    ['path', { d: 'M12 21v-4', key: 'door' }],
]);
const Chalice = createLucideIcon('chalice', [
    ['path', { d: 'M6 3h12c0 5.5-2.5 9-6 9S6 8.5 6 3Z', key: 'cup' }],
    ['path', { d: 'M12 12v6M10 15h4', key: 'stem' }],
    ['path', { d: 'M7.5 21c.5-2 2.3-3 4.5-3s4 1 4.5 3Z', key: 'foot' }],
]);
const Dove = createLucideIcon('dove', [
    ['path', { d: 'M21.5 6.8 19 5.2a3.2 3.2 0 0 0-5.4 1.6C13 9 11.5 10.2 9.5 9.7 6.5 8.9 4.3 6.5 2.8 3c-.7 5.2.9 9 4.4 11L2.5 18.5c4.2 2.2 8.7 2 11.9-.3 2.8-2 4.5-4.8 4.9-8.7Z', key: 'body' }],
    ['path', { d: 'M7.2 14c1.8.9 3.7 1 5.6.3', key: 'wing' }],
]);

const ICONS = {
    rosary: Rosary,
    church: Church,
    chalice: Chalice,
    dove: Dove,
    home: House,
    'all-prayers': HouseHeart,
    mysteries: BookOpen,
    prayers: Book,
    pray: ArrowRightFromLine,
    progress: Flag,
    done: Check,
    sparkles: Sparkles,
} satisfies Record<string, LucideIcon>;

interface IconProps {
    name: keyof typeof ICONS;
    /** A number is in pixels. Without it, the icon is as high as the letters around it. */
    size?: number | string;
    strokeWidth?: number;
    color?: string;
    className?: string;
    /** What a screen reader says. Leave it out when the words are already next to the icon. */
    label?: string;
}

export function Icon({ name, size = '1em', className = '', label, ...look }: IconProps) {
    const Drawing = ICONS[name];
    return <Drawing size={size} className={`ui-icon ${className}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} {...look} />;
}
