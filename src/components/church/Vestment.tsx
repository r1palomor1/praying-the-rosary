import type { Vestment as Colour } from '../../utils/churchYear';
import { VESTMENT_HEX } from '../../utils/vestmentColours';

/** What the priest wears at Mass, in the colour of the day. The name of the colour always stands beside it. */
export function Vestment({ colour, className = '' }: { colour: Colour; className?: string }) {
    return (
        <svg viewBox="0 0 48 48" className={`church-vestment ${className}`} aria-hidden="true">
            <path d="M18 4.5C10 8.5 4 17.5 2 29c4 3.6 7.6 4.3 11 3.6 1.8 6.6 5.8 11 11 12.4 5.2-1.4 9.2-5.8 11-12.4 3.4.7 7 0 11-3.6-2-11.5-8-20.5-16-24.5-1.5 4.3-10.5 4.3-12 0Z" fill={VESTMENT_HEX[colour]} />
            <path d="M13 32.6c-.8-3.2-1-6.3-.8-9.3M35 32.6c.8-3.2 1-6.3.8-9.3" fill="none" stroke="#0F172A" strokeOpacity="0.35" strokeWidth="1.3" />
            <path d="M14.3 7 24 20.5 33.7 7M24 20.5V45" fill="none" stroke="#C79A2B" strokeWidth="3.6" strokeLinejoin="round" />
        </svg>
    );
}
