import type { ReactNode } from 'react';
import { churchDayOf, seasonsAround } from '../../utils/churchYear';
import { diffDays } from '../../utils/dates';
import type { Language } from '../../types';
import { SEASON_COLOUR, VESTMENT_HEX } from '../../utils/vestmentColours';
import { WORDS } from './words';

const RADIUS = 98;
/** Between two seasons, in degrees. */
const GAP = 0.9;
const LINE = 14;
/** From the middle to the edges, with the words around the wheel. */
const SIDE = 186;
const TOP = 136;

/** A place on the wheel. 0 degrees is at the top, and it goes as a clock does. */
const at = (degrees: number, radius: number): [number, number] => {
    const angle = (degrees * Math.PI) / 180;
    return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
};

interface YearWheelProps {
    date: string;
    isToday: boolean;
    language: Language;
    /** What is in the middle of the wheel. */
    children: ReactNode;
}

/** The year of the Church, from Advent to Advent, with a gold point for the day. */
export function YearWheel({ date, isToday, language, children }: YearWheelProps) {
    const t = WORDS[language];
    const parts = seasonsAround(date);
    const first = parts[0].from;
    const degreesPerDay = 360 / (diffDays(first, parts[parts.length - 1].to) + 1);
    const { season: now } = churchDayOf(date);

    const arcs = parts.map(({ season, from, to }, index) => {
        // Two seasons may share a day: one ends where the next begins
        const end = parts[index + 1]?.from;
        const begins = diffDays(first, from) * degreesPerDay;
        const ends = end ? diffDays(first, end) * degreesPerDay : 360;
        const isNow = season === now && date >= from && date <= to;
        const lines = [...(isNow && isToday ? [t.today] : []), ...t.season[season].short.split(' ')];
        // Advent is at the top, above the end of the year before. It makes room for Christmas beside it.
        const middle = (begins + ends) / 2;
        // The present season is broader. Above and below it there is room to keep away from it, but not at the sides.
        const labelRadius = season === 'advent' ? 121 : isNow ? 117 + Math.abs(at(middle, 7)[1]) : 117;
        const [x, y] = at(middle, labelRadius);
        // Above the wheel the words end at their place, below it they begin there, and beside it they are in the middle
        const top = y + 4 - ((lines.length - 1) * LINE * (1 - (y / labelRadius) ** 3)) / 2;
        return { season, from, begins, ends, isNow, lines, x: season === 'advent' ? x - 16 : x, top, side: x > 30 ? 'start' as const : x < -30 ? 'end' as const : 'middle' as const };
    });
    // Easter can be at the bottom, and then its name needs room
    const height = TOP + Math.max(126, ...arcs.map(({ top, lines }) => top + (lines.length - 1) * LINE + 5));
    const [x, y] = at((diffDays(first, date) + 0.5) * degreesPerDay, RADIUS);

    return (
        <div className="church-wheel-box">
            <svg className="church-wheel" viewBox={`${-SIDE} ${-TOP} ${2 * SIDE} ${height}`} role="img" aria-label={t.wheel(t.season[now].short)}>
                {arcs.map(({ season, from, begins, ends, isNow, lines, x, top, side }) => {
                    const radius = isNow ? RADIUS + 1.5 : RADIUS;
                    const [x0, y0] = at(begins + GAP, radius);
                    const [x1, y1] = at(ends - GAP, radius);
                    return (
                        <g key={from}>
                            <path
                                d={`M${x0} ${y0}A${radius} ${radius} 0 ${ends - begins > 180 ? 1 : 0} 1 ${x1} ${y1}`}
                                fill="none" stroke={VESTMENT_HEX[SEASON_COLOUR[season]]} strokeWidth={isNow ? 23 : 15} strokeOpacity={isNow ? 1 : 0.8}
                            />
                            <text textAnchor={side} className={isNow ? 'is-now' : ''}>
                                {lines.map((line, row) => (
                                    <tspan key={line} x={x} y={top + row * LINE} className={isNow && isToday && row === 0 ? 'is-today' : ''}>{line}</tspan>
                                ))}
                            </text>
                        </g>
                    );
                })}
                <circle cx={x} cy={y} r="7.5" fill="#D4AF37" stroke="#0F172A" strokeWidth="3" />
            </svg>
            <div className="church-wheel-middle" style={{ top: `${(100 * TOP) / height}%` }}>{children}</div>
        </div>
    );
}
