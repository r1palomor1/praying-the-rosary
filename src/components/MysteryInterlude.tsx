import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { fileOf } from '../data/artwork';
import { numberedMystery } from '../data/mysteryNames';
import type { AnnouncementPart, SessionState } from '../engine/prayerSession';
import type { Announcement, Language, MysterySetType } from '../types';
import type { PrayerFlowEngine } from '../utils/prayerFlowEngine';
import { MysteryArt } from './shared/MysteryArt';
import { Button } from './ui/Button';
import { ProgressRing } from './ui/ProgressRing';
import './MysteryInterlude.css';

interface Mystery {
    decade: NonNullable<ReturnType<PrayerFlowEngine['getCurrentDecadeInfo']>>;
    /** The meditation. */
    reflection: string;
    /** What this decade is offered for. */
    intentions?: ReactNode;
}

interface MysteryInterludeProps {
    mysteryType: MysterySetType;
    language: Language;
    announcement: Announcement;
    /** The mystery that is being announced. Null when the prayers go on: then this fades away. */
    mystery: Mystery | null;
    /** The part that is being said. */
    spokenPart?: AnnouncementPart;
    /** Adds the highlighting. */
    renderText: (text: string) => ReactNode;
    /** The silence that has begun. */
    silence: SessionState['silence'];
    /** A silence will follow, so there is room for it from the beginning. */
    willBeSilent: boolean;
    onSkip: () => void;
}

const WORDS = {
    en: { fruit: 'Fruit:', reflection: 'Reflection', silence: 'Silence for meditation', left: (seconds: number) => `${seconds} seconds left`, skip: 'Skip' },
    es: { fruit: 'Fruto:', reflection: 'Reflexión', silence: 'Silencio para meditar', left: (seconds: number) => `Quedan ${seconds} segundos`, skip: 'Saltar' },
};

/** As long as it fades, and a little more. */
const LEAVING = 750;

/** A picture that cannot be loaded does not hold up the words. */
const PATIENCE = 800;

function Countdown({ silence: { seconds, since }, language }: { silence: NonNullable<SessionState['silence']>; language: Language }) {
    const secondsLeft = () => Math.min(seconds, Math.max(0, Math.ceil(since / 1000 + seconds - Date.now() / 1000)));
    const [left, setLeft] = useState(secondsLeft);
    useEffect(() => {
        const timer = setInterval(() => setLeft(secondsLeft()), 250);
        return () => clearInterval(timer);
    });
    return <ProgressRing value={left / seconds} label={WORDS[language].left(left)} size={52}>{left}</ProgressRing>;
}

/** When a decade begins, its mystery fills the screen for as long as it is announced, and during the silence after it. */
export function MysteryInterlude({ mysteryType, language, announcement, mystery, spokenPart, renderText, silence, willBeSilent, onSkip }: MysteryInterludeProps) {
    const t = WORDS[language];
    const [drawn, setDrawn] = useState('');
    // It still shows the mystery while it fades away
    const [last, setLast] = useState(mystery);
    if (mystery && mystery.decade.number !== last?.decade.number) setLast(mystery);
    const isLeaving = mystery === null;
    useEffect(() => {
        if (!isLeaving) return;
        const timer = setTimeout(() => {
            setLast(null);
            setDrawn('');
        }, LEAVING);
        return () => clearTimeout(timer);
    }, [isLeaving]);

    const shown = mystery ?? last;
    const picture = shown?.decade.imageUrl;
    const file = picture ? fileOf(picture) : '';
    useEffect(() => {
        if (isLeaving) return;
        const timer = setTimeout(() => setDrawn(file), PATIENCE);
        return () => clearTimeout(timer);
    }, [isLeaving, file]);

    // Known to the browser as invisible first. Otherwise a picture that is there at once would make it jump in.
    const section = useRef<HTMLElement>(null);
    const isThere = shown !== null;
    useLayoutEffect(() => { if (isThere) section.current?.getBoundingClientRect(); }, [isThere]);

    // Large letters make the header higher. The words begin below it.
    useLayoutEffect(() => {
        const header = section.current?.parentElement?.querySelector<HTMLElement>('.prayer-header');
        if (!isThere || !header || typeof ResizeObserver === 'undefined') return;
        const measure = () => section.current?.style.setProperty('--header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
        const observer = new ResizeObserver(measure);
        measure();
        observer.observe(header);
        return () => observer.disconnect();
    }, [isThere]);

    // Someone who goes through the screen with the keyboard is not sent back to its beginning
    const button = useRef<HTMLButtonElement>(null);
    const skip = () => {
        if (button.current?.matches(':focus-visible')) button.current.closest('.has-interlude')?.querySelector<HTMLElement>('.nav-btn-audio')?.focus();
        onSkip();
    };

    if (!shown) return null;
    const { number, title, fruit, scripture } = shown.decade;
    const words = (part: AnnouncementPart, text: string) => <p className="prayer-text">{!isLeaving && spokenPart === part ? renderText(text) : text}</p>;
    const isSilent = !isLeaving && silence !== null;
    return (
        <section ref={section} className={`mystery-interlude cinematic-container ${isLeaving ? 'is-leaving' : drawn === file ? 'is-shown' : ''}`} inert={isLeaving} aria-label={numberedMystery(mysteryType, number, language)}>
            {picture && <MysteryArt picture={picture} language={language} isMoving onReady={() => setDrawn(file)} />}
            <div className="cinematic-content">
                <div className="cinematic-room">
                    <div className="cinematic-main">
                        <div className="prayer-words">
                            <p className="mystery-interlude-number">{numberedMystery(mysteryType, number, language)}</p>
                            <h2 className="prayer-title">{title}</h2>
                            {fruit && <p className="prayer-fruit">{t.fruit} {fruit}</p>}
                            {shown.intentions}
                            {scripture && announcement !== 'short' && (
                                <>
                                    <h3 className="mystery-interlude-heading">{scripture.reference}</h3>
                                    {words('scripture', scripture.text)}
                                </>
                            )}
                            {shown.reflection && announcement === 'full' && (
                                <>
                                    <h3 className="mystery-interlude-heading">{t.reflection}</h3>
                                    {words('reflection', shown.reflection)}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            <div className="cinematic-dock">
                {willBeSilent && (
                    <div className={`mystery-interlude-silence ${isSilent ? 'has-begun' : ''}`} inert={!isSilent}>
                        {silence ? <Countdown key={silence.since} silence={silence} language={language} /> : <span />}
                        <p>{t.silence}</p>
                        <Button look="secondary" ref={button} onClick={skip}>{t.skip}</Button>
                    </div>
                )}
            </div>
        </section>
    );
}
