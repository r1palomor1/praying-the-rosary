import { BeadString, type GoTo } from './BeadString';
import { MysteryArt } from './shared/MysteryArt';
import { PrayerWords, type PrayerWordsProps } from './shared/PrayerWords';
import './ClassicMysteryView.css';

interface ClassicMysteryViewProps extends PrayerWordsProps {
    userWantsTextHidden: boolean;
    /** A tap on a bead leads there. */
    goTo?: GoTo;
    /** The voice prays, so the picture moves a little. */
    isMoving?: boolean;
    /** Something lies in front of it. */
    isCovered?: boolean;
}

/** The classic layout: the prayer in a card, and the picture below it. */
export function ClassicMysteryView({ userWantsTextHidden, goTo, isMoving, isCovered, ...words }: ClassicMysteryViewProps) {
    const { currentStep: step, decadeInfo, language } = words;
    const picture = step.imageUrl ?? decadeInfo?.imageUrl;

    return (
        <div className={`classic-container ${userWantsTextHidden ? 'is-text-hidden' : ''} ${step.type === 'litany_of_loreto' ? 'has-litany' : ''}`} inert={isCovered}>
            <main className="classic-card">
                <PrayerWords {...words} isTextHidden={userWantsTextHidden} />
                {'decadeNumber' in step && step.decadeNumber && <BeadString step={step} language={language} goTo={goTo} />}
            </main>
            {picture && <MysteryArt picture={picture} language={language} isMoving={isMoving} />}
        </div>
    );
}
