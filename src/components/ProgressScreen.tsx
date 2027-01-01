import { useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useDataVersion } from '../data-safety/dataEvents';
import { useNavigationHandler } from '../hooks/useNavigationHandler';
import { useToday } from '../hooks/useToday';
import { getReadingDays } from '../utils/dailyReadingsHistory';
import { mysteryByDay, readRecord } from '../utils/prayerRecord';
import { BottomNav } from './BottomNav';
import { DayEditorSheet } from './DayEditorSheet';
import { LastSevenDays } from './progress/LastSevenDays';
import { LastThirtyDays } from './progress/LastThirtyDays';
import { MonthCard } from './progress/MonthCard';
import { YearCard } from './progress/YearCard';
import { WORDS, dateText } from './progress/words';
import './ProgressScreen.css';

interface ProgressScreenProps {
    onNavigateHome: () => void;
    onNavigateToMysteries?: () => void;
    onNavigateToPrayers?: () => void;
    onStartPrayer?: () => void;
    onReadBible: () => void;
}

const TITLE = { en: 'Your Prayer Journey', es: 'Tu Camino de Oración' };

export function ProgressScreen({ onNavigateHome, onNavigateToMysteries, onNavigateToPrayers, onStartPrayer, onReadBible }: ProgressScreenProps) {
    const { language, currentMysterySet } = useApp();
    // The numbers below are read from storage when the page opens, and again after a change, an import or its undo
    const version = useDataVersion(['rosary', 'readings']);
    const { record, mysteries, readingDays } = useMemo(
        () => ({ version, record: readRecord('rosary'), mysteries: mysteryByDay(), readingDays: getReadingDays() }),
        [version],
    );
    const today = useToday();
    const [chosenMonth, setChosenMonth] = useState<string | null>(null);
    const month = chosenMonth ?? today.slice(0, 7);
    const [editedDay, setEditedDay] = useState<string | null>(null);
    const monthCard = useRef<HTMLElement>(null);

    const openMonth = (chosen: string) => {
        setChosenMonth(chosen);
        const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        monthCard.current?.scrollIntoView({ block: 'start', behavior: isCalm ? 'auto' : 'smooth' });
    };

    const handleTabChange = useNavigationHandler({
        onNavigateHome,
        onNavigateToProgress: undefined,
        onNavigateToMysteries,
        onNavigateToPrayers
    });

    const handleStartPrayer = () => {
        if (onStartPrayer) {
            onNavigateHome(); // Go to home first, then start prayer
            setTimeout(() => onStartPrayer(), 100);
        }
    };

    return (
        <div className="progress-page" data-accent={currentMysterySet}>
            <header className="progress-header">
                <h1>{TITLE[language]}</h1>
                <p>{dateText(today, language, { dateStyle: 'full' })}</p>
            </header>

            <main className="progress-cards">
                <MonthCard
                    ref={monthCard}
                    month={month}
                    record={record}
                    mysteries={mysteries}
                    readingDays={readingDays}
                    today={today}
                    language={language}
                    onMonth={setChosenMonth}
                    onDay={setEditedDay}
                />
                <LastSevenDays mysteries={mysteries} readingDays={readingDays} today={today} language={language} onReadBible={onReadBible} />
                <YearCard month={month} record={record} mysteries={mysteries} today={today} language={language} onMonth={setChosenMonth} onOpenMonth={openMonth} />
                <LastThirtyDays record={record} mysteries={mysteries} today={today} language={language} />
            </main>

            {/* Bottom Navigation */}
            <div className="bottom-section">
                <BottomNav
                    activeTab="home"
                    onTabChange={handleTabChange}
                    onStartPrayer={handleStartPrayer}
                    showProgress={false}
                />
            </div>

            {/* After the navigation, so that it is on top of it */}
            {editedDay && (
                <DayEditorSheet
                    day={editedDay}
                    language={language}
                    nameOf={(mysteryType) => WORDS[language].set[mysteryType]}
                    onClose={() => setEditedDay(null)}
                />
            )}
        </div>
    );
}

export default ProgressScreen;
