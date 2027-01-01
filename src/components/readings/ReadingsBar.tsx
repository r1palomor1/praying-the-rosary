import { useApp } from '../../context/AppContext';
import { killDailyReadingsPlayback, pauseReadings, resumeReadings } from '../../readings/readingsPlayer';
import { useReadingsPlayer } from '../../readings/useReadingMarks';
import { formatCitation } from '../../utils/textSanitizer';
import { ReaderBar } from '../shared/ReaderBar';

const NAMES = { en: 'Daily Readings', es: 'Lecturas Diarias' };

/** The bar while the readings of a day are read aloud. */
export function ReadingsBar({ isInReader, onOpen }: { isInReader?: boolean; onOpen: () => void }) {
    const { language } = useApp();
    const { status, part, words, wordsLeft } = useReadingsPlayer();
    if (status === 'idle') return null;
    return (
        <ReaderBar
            className="readings-bar"
            title={part?.title ?? NAMES[language]}
            about={part?.citation ? formatCitation(part.citation, language) : undefined}
            isPlaying={status === 'playing'}
            words={words}
            wordsLeft={wordsLeft}
            isInReader={isInReader}
            onOpen={onOpen}
            onPause={pauseReadings}
            onGoOn={resumeReadings}
            onStop={killDailyReadingsPlayback}
        />
    );
}
