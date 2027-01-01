import { killBiblePlayback, pauseBible, resumeBible } from '../../bible/biblePlayer';
import { BIBLE_WORDS } from '../../bible/bibleScript';
import { useBiblePlayer } from '../../bible/useBiblePlayer';
import { useApp } from '../../context/AppContext';
import { ReaderBar } from '../shared/ReaderBar';

/** The bar while the Bible is read aloud. */
export function BibleBar({ isInReader, onOpen }: { isInReader?: boolean; onOpen: () => void }) {
    const { language } = useApp();
    const { status, day, chapter, words, wordsLeft } = useBiblePlayer();
    if (status === 'idle') return null;
    const today = `${BIBLE_WORDS[language].day} ${day}`;
    return (
        <ReaderBar
            className="bible-bar"
            title={chapter ?? today}
            about={chapter ? today : undefined}
            isPlaying={status === 'playing'}
            words={words}
            wordsLeft={wordsLeft}
            isInReader={isInReader}
            onOpen={onOpen}
            onPause={pauseBible}
            onGoOn={resumeBible}
            onStop={killBiblePlayback}
        />
    );
}
