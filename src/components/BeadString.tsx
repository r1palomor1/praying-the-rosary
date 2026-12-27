import { useEffect, useId, useRef, useState } from 'react';
import { mysterySets } from '../data/mysteries';
import { numberedDecade, numberedMystery } from '../data/mysteryNames';
import { BEADS, LAST_BEAD, beadOf, prayerCount, stepOfBead, stepOfDecade } from '../engine/decade';
import type { Language, MysterySetType } from '../types';
import type { PrayerStep } from '../utils/prayerFlowEngine';
import { ConfirmModal } from './ConfirmModal';
import './BeadString.css';

/** Where a tap on a bead leads. Without it, the beads only show the place. */
export interface GoTo {
    mysteryType: MysterySetType;
    stepIndex: number;
    onGoTo: (stepIndex: number) => void;
}

interface BeadStringProps {
    step: PrayerStep;
    language: Language;
    goTo?: GoTo;
}

const WORDS = {
    en: {
        father: 'Our Father', hailMary: 'Hail Mary', glory: 'Glory Be', skip: 'Skip prayers?', stay: 'Stay here', go: 'Go there', close: 'Close',
        question: (title: string, count: number) => `Go to “${title}”? You would skip ${count} prayers.`,
    },
    es: {
        father: 'Padre Nuestro', hailMary: 'Ave María', glory: 'Gloria', skip: '¿Saltar oraciones?', stay: 'Quedarme aquí', go: 'Ir allí', close: 'Cerrar',
        question: (title: string, count: number) => `¿Ir a «${title}»? Se saltarían ${count} oraciones.`,
    },
};

// ─── The drawing: a string that hangs a little, with a larger bead at each end ───

const WIDTH = 596;
const HEIGHT = 56;
const PLACES = Array.from({ length: BEADS }, (_, bead) => ({
    x: bead === 0 ? 24 : bead === LAST_BEAD ? WIDTH - 24 : 91 + (bead - 1) * 46,
    y: 17 + 15 * Math.sin((Math.PI * bead) / LAST_BEAD),
    radius: bead === 0 || bead === LAST_BEAD ? 12.5 : 9,
}));
const CORD = PLACES.map(({ x, y }, bead) => {
    if (bead === 0) return `M0 ${y - 6}L${x} ${y}`;
    const before = PLACES[bead - 1];
    const middle = (before.x + x) / 2;
    return `C${middle} ${before.y} ${middle} ${y} ${x} ${y}`;
}).join('') + `L${WIDTH} ${PLACES[0].y - 6}`;

const looks = (place: number, now: number) => (place < now ? 'is-prayed' : place === now ? 'is-now' : '');

/** The present decade as a string of beads, and below it the five decades. */
export function BeadString({ step, language, goTo }: BeadStringProps) {
    const t = WORDS[language];
    const light = useId();
    const string = useRef<HTMLDivElement>(null);
    const [skipTo, setSkipTo] = useState<number | null>(null);
    const decade = step.decadeNumber ?? 1;
    const now = beadOf(step);
    const mysteries = mysterySets.find(({ type }) => type === goTo?.mysteryType)?.mysteries;
    const count = now < 0 && goTo ? numberedMystery(goTo.mysteryType, decade, language) : prayerCount(step, language);

    // On a phone the string is wider than the screen: the present bead is in the middle
    const isFirst = useRef(true);
    useEffect(() => {
        const element = string.current;
        if (!element) return;
        const isCalm = isFirst.current || matchMedia('(prefers-reduced-motion: reduce)').matches;
        isFirst.current = false;
        element.scrollTo?.({ left: PLACES[Math.max(0, now)].x - element.clientWidth / 2, behavior: isCalm ? 'instant' : 'smooth' });
    }, [now, decade]);

    /** Going back, or on from the last prayer of a decade, skips nothing. */
    const openDecade = (number: number) => {
        if (!goTo) return;
        if (stepOfDecade(number) > goTo.stepIndex + 1) setSkipTo(number);
        else goTo.onGoTo(stepOfDecade(number));
    };

    return (
        <section className="bead-string" role="group" aria-label={`${count}, ${numberedDecade(decade, language)}`}>
            <p className="bead-string-count" aria-hidden="true">{count}</p>
            <div className="bead-string-room" ref={string}>
                <div style={{ width: WIDTH, height: HEIGHT }}>
                    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
                        <defs>
                            <radialGradient id={light} cx=".38" cy=".32" r=".75">
                                <stop offset="0" stopColor="#FFFFFF" />
                                <stop offset=".3" stopColor="var(--accent-text)" />
                                <stop offset="1" stopColor="var(--accent)" />
                            </radialGradient>
                        </defs>
                        <path className="bead-cord" d={CORD} />
                        {PLACES.map(({ x, y, radius }, bead) => (
                            <g key={bead} className={`bead ${looks(bead, now)}`}>
                                <circle className="bead-glow" cx={x} cy={y} r={radius + 5} />
                                <circle className="bead-edge" cx={x} cy={y} r={radius} />
                                <circle className="bead-light" cx={x} cy={y} r={radius - 0.75} fill={`url(#${light})`} />
                            </g>
                        ))}
                    </svg>
                    {goTo && PLACES.map(({ x, y }, bead) => (
                        <button
                            key={bead}
                            type="button"
                            className="bead-button"
                            style={{ left: x, top: y }}
                            aria-label={bead === 0 ? t.father : bead === LAST_BEAD ? t.glory : `${t.hailMary} ${bead}`}
                            aria-current={bead === now ? 'step' : undefined}
                            onClick={() => goTo.onGoTo(stepOfBead(decade, bead))}
                        />
                    ))}
                </div>
            </div>
            <div className="bead-string-decades">
                {[1, 2, 3, 4, 5].map((number) => goTo ? (
                    <button
                        key={number}
                        type="button"
                        className={`bead-decade ${looks(number, decade)}`}
                        aria-label={`${numberedMystery(goTo.mysteryType, number, language)}: ${mysteries?.[number - 1].title[language]}`}
                        aria-current={number === decade ? 'step' : undefined}
                        onClick={() => openDecade(number)}
                    ><i /></button>
                ) : <span key={number} className={`bead-decade ${looks(number, decade)}`}><i /></span>)}
            </div>

            {goTo && skipTo !== null && (
                <ConfirmModal
                    isOpen
                    look="primary"
                    title={t.skip}
                    message={t.question(mysteries?.[skipTo - 1].title[language] ?? '', stepOfDecade(skipTo) - goTo.stepIndex - 1)}
                    confirmText={t.go}
                    cancelText={t.stay}
                    closeLabel={t.close}
                    onConfirm={() => {
                        setSkipTo(null);
                        goTo.onGoTo(stepOfDecade(skipTo));
                    }}
                    onCancel={() => setSkipTo(null)}
                />
            )}
        </section>
    );
}
