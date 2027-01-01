import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useToday } from '../../hooks/useToday';
import { useBackToClose } from '../../navigation/useBack';
import { monthText } from '../progress/words';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Sheet } from '../ui/Sheet';
import { DayView } from './DayView';
import { MonthView } from './MonthView';
import { WORDS } from './words';
import './TodayInChurch.css';

interface TodayInChurchProps {
    onClose: () => void;
    onOpenReadings: () => void;
    onOpenRosary: () => void;
}

/** The day of the Church, and a month in her colours. It all comes with the app, so it needs no internet. */
export default function TodayInChurch({ onClose, onOpenReadings, onOpenRosary }: TodayInChurchProps) {
    const { language } = useApp();
    const t = WORDS[language];
    const today = useToday();
    const [view, setView] = useState<'day' | 'month'>('day');
    const [month, setMonth] = useState(today.slice(0, 7));
    const [withSaints, setWithSaints] = useState(false);
    /** A day that was touched in the month. */
    const [chosen, setChosen] = useState<string | null>(null);

    const backToMonth = () => setChosen(null);
    useBackToClose(chosen !== null, backToMonth);
    /** Back in the month, the person is where they touched the day, and not at the top. */
    const content = useRef<HTMLDivElement>(null);
    const place = useRef(0);
    const open = (day: string) => {
        place.current = content.current?.parentElement?.scrollTop ?? 0;
        setChosen(day);
    };
    useEffect(() => {
        if (!chosen && content.current?.parentElement) content.current.parentElement.scrollTop = place.current;
    }, [chosen]);

    const show = (next: 'day' | 'month') => {
        place.current = 0;
        setView(next);
        setChosen(null);
        // The month is always the present one at first
        if (next === 'day') setMonth(today.slice(0, 7));
    };
    const date = view === 'day' ? today : chosen;

    return (
        <Sheet
            title={t.title}
            closeLabel={t.close}
            height="tall"
            accent="gold"
            className="church-sheet"
            step={chosen ?? view}
            // The X closes all of it, and Escape goes back to the month first
            onClose={chosen ? backToMonth : onClose}
            closeButton={<IconButton label={t.close} onClick={onClose}><X size={24} /></IconButton>}
            bar={<SegmentedControl label={t.view} value={view} onChange={show} options={[{ value: 'day', name: t.today }, { value: 'month', name: t.month }]} />}
        >
            <div ref={content}>
                {view === 'month' && chosen && <Button look="quiet" className="church-back" onClick={backToMonth}><ChevronLeft size={20} />{monthText(month, language)}</Button>}
                {date
                    ? <DayView date={date} isToday={date === today} language={language} onOpenReadings={onOpenReadings} onOpenRosary={onOpenRosary} />
                    : <MonthView month={month} today={today} language={language} withSaints={withSaints} onSaints={setWithSaints} onMonth={setMonth} onDay={open} />}
            </div>
        </Sheet>
    );
}
