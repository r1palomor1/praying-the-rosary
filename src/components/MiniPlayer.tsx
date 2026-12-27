import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePrayerSession, useSessionState } from '../context/prayerSessionContext';
import { CLOSING_PICTURE, artworkOf, type Picture } from '../data/artwork';
import { placeInRosary } from '../data/mysteryNames';
import { prayerCount } from '../engine/decade';
import { rosaryIntro } from '../engine/rosaryScript';
import type { Language, MysterySetType } from '../types';
import { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { IconButton } from './ui/IconButton';
import './MiniPlayer.css';

interface MiniPlayerProps {
    /** A screen is open on which this bar controls the voice. */
    isHere: boolean;
    isShown: boolean;
    /** Back to the prayer. The voice goes on. */
    onOpen: () => void;
    onClose: () => void;
}

const WORDS = {
    en: { player: 'The Rosary you are praying', open: 'Back to the prayer', pause: 'Pause', play: 'Play', close: 'Stop and close' },
    es: { player: 'El Rosario que estás rezando', open: 'Volver a la oración', pause: 'Pausar', play: 'Reproducir', close: 'Detener y cerrar' },
};

/** What is being prayed, where that is in the Rosary, and its picture. */
function describe(mysteryType: MysterySetType, stepIndex: number, isIntro: boolean, language: Language) {
    const engine = new PrayerFlowEngine(mysteryType, language);
    engine.jumpToStep(stepIndex);
    const step = engine.getCurrentStep();
    const decade = engine.getCurrentDecadeInfo();
    // Its number is already in the second line
    const prayer = decade && step.type === 'decade_announcement' ? decade.title : prayerCount(step, language);
    return {
        prayer: isIntro ? rosaryIntro(mysteryType, language).title : prayer,
        place: isIntro ? '' : placeInRosary(mysteryType, stepIndex, decade?.number, language),
        picture: decade?.imageUrl ?? step.imageUrl ?? CLOSING_PICTURE,
        progress: engine.getProgress(),
    };
}

/** A square of the painting around the main face. */
function SmallPicture({ picture }: { picture: Picture }) {
    const { window: [left, top, right, bottom], face = top } = artworkOf(picture);
    const size = (right - left) * 0.72;
    const above = Math.min(Math.max(top, face - size * 0.4), bottom - size);
    const place = { left: (left + right - size) / 2, top: above };
    const style: CSSProperties = { width: `${10000 / size}%`, height: `${10000 / size}%`, left: `${(-place.left / size) * 100}%`, top: `${(-place.top / size) * 100}%` };
    return <span className="mini-player-picture"><img src={typeof picture === 'string' ? picture : picture.sm} alt="" style={style} /></span>;
}

/** The voice prays while another page of the Rosary is open: what it says, a pause, and the way back. */
export function MiniPlayer({ isHere, isShown, onOpen, onClose }: MiniPlayerProps) {
    const { language } = useApp();
    const session = usePrayerSession();
    const { prayerId, stepIndex, status, part } = useSessionState();
    const isPlaying = status === 'playing';
    const isIntro = part === 'intro';
    const t = WORDS[language];

    // It keeps its last words while it goes away. On another screen it is gone at once.
    const [isNeeded, setIsNeeded] = useState(isShown);
    if (isNeeded !== (isShown || (isHere && isNeeded))) setIsNeeded(isShown);
    const now = useMemo(() => (isNeeded && prayerId ? describe(prayerId, stepIndex, isIntro, language) : null), [isNeeded, prayerId, stepIndex, isIntro, language]);

    // The pages and the short messages leave room for it
    useEffect(() => {
        if (!isShown) return;
        document.documentElement.dataset.miniPlayer = 'shown';
        return () => { delete document.documentElement.dataset.miniPlayer; };
    }, [isShown]);

    if (!now || !prayerId) return null;
    const close = () => {
        // The button that has the focus goes away
        document.querySelector<HTMLElement>('.bottom-nav button')?.focus({ preventScroll: true });
        onClose();
    };
    return (
        <aside className={`mini-player ${isShown ? 'is-shown' : ''}`} data-accent={prayerId} aria-label={t.player} inert={!isShown}>
            <button type="button" className="mini-player-open" onClick={onOpen} aria-label={`${t.open}: ${[now.prayer, now.place].filter(Boolean).join(', ')}`}>
                <SmallPicture picture={now.picture} />
                <span className="mini-player-words">
                    <strong>{now.prayer}</strong>
                    {now.place && <small>{now.place}</small>}
                </span>
            </button>
            <IconButton label={isPlaying ? t.pause : t.play} onClick={() => (isPlaying ? session.pause() : session.play())}>
                {isPlaying ? <Pause size={22} fill="currentColor" strokeWidth={1.5} /> : <Play size={22} fill="currentColor" />}
            </IconButton>
            <IconButton label={t.close} onClick={close}><X size={22} /></IconButton>
            <div className="mini-player-line"><i style={{ transform: `scaleX(${now.progress / 100})` }} /></div>
        </aside>
    );
}
