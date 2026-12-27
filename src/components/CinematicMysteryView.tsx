import { useLayoutEffect, useRef } from 'react';
import { CLOSING_PICTURE } from '../data/artwork';
import { BeadString, type GoTo } from './BeadString';
import { MysteryArt } from './shared/MysteryArt';
import { PrayerWords, type PrayerWordsProps } from './shared/PrayerWords';
import './CinematicMysteryView.css';

interface CinematicMysteryViewProps extends PrayerWordsProps {
    showPrayerText: boolean;
    /** A tap on a bead leads there. */
    goTo?: GoTo;
    /** The voice prays, so the picture moves a little. */
    isMoving?: boolean;
    /** Something lies in front of it. */
    isCovered?: boolean;
}

/** The full-screen layout: the prayer over the picture. On a wide screen they stand side by side. */
export function CinematicMysteryView({ showPrayerText, goTo, isMoving, isCovered, ...words }: CinematicMysteryViewProps) {
    const { currentStep: step, decadeInfo, language } = words;
    const isLitany = step.type === 'litany_of_loreto';
    const picture = decadeInfo?.imageUrl ?? step.imageUrl ?? (isLitany ? CLOSING_PICTURE : undefined);

    // Each prayer is shown from its beginning
    const content = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => { if (content.current) content.current.scrollTop = 0; }, [step.type, decadeInfo?.number, step.title, step.text]);

    return (
        <div className={`cinematic-container ${isLitany ? 'has-litany' : ''}`} inert={isCovered}>
            {picture && <MysteryArt picture={picture} language={language} isMoving={isMoving} />}
            <div className="cinematic-content" ref={content}>
                <div className="cinematic-room">
                    <main className="cinematic-main"><PrayerWords {...words} isTextHidden={!showPrayerText} /></main>
                </div>
            </div>
            <div className="cinematic-dock">{'decadeNumber' in step && step.decadeNumber && <BeadString step={step} language={language} goTo={goTo} />}</div>
        </div>
    );
}
