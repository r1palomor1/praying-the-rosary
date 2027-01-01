import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { localISODate } from '../utils/dates';
import { mysteryOfDay } from '../utils/mysteryOfDay';
import { lastDayOf, monthNumbers, readRecord, runUntil, yearNumbers } from '../utils/prayerRecord';
import { EnhancedStatsCards } from './EnhancedStatsCards';
import { Dialog } from './ui/Dialog';
import './shared/Calendar.css';
import './SacredProgressModal.css';

interface SacredProgressModalProps {
    onClose: () => void;
}

export function SacredProgressModal({ onClose }: SacredProgressModalProps) {
    const { language } = useApp();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedYear, setSelectedYear] = useState<number | null>(null);

    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();

    const today = localISODate();
    const monthKey = localISODate(new Date(currentYear, currentMonth, 1)).slice(0, 7);
    const lastDay = lastDayOf(monthKey);
    const until = today < lastDay ? today : lastDay;
    const record = readRecord('sacred');
    const firstYear = Number((record.dates[0] ?? today).slice(0, 4));
    const thisYear = Number(today.slice(0, 4));
    const availableYears = Array.from({ length: thisYear - firstYear + 1 }, (_, index) => thisYear - index);
    // December of a year that is over
    const isArchiveView = currentYear < thisYear && currentMonth === 11;

    const translations = {
        en: {
            title: 'Your Prayer Journey',
            close: 'Close',
            previousMonth: 'Previous month',
            nextMonth: 'Next month',
            selectYear: 'Select Year',
            yearEnd: 'Year-End Stats'
        },
        es: {
            title: 'Tu Camino de Oración',
            close: 'Cerrar',
            previousMonth: 'Mes anterior',
            nextMonth: 'Mes siguiente',
            selectYear: 'Seleccionar Año',
            yearEnd: 'Estadísticas de Fin de Año'
        }
    };

    const t = translations[language];

    const monthNames = {
        en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
        es: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
    };

    const dayNames = {
        en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
        es: ['D', 'L', 'M', 'M', 'J', 'V', 'S']
    };

    const renderCalendar = () => {
        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const days = [];

        // Empty cells
        for (let i = 0; i < firstDay; i++) {
            days.push(<div key={`empty-${i}`} className="calendar-day-v2 empty"></div>);
        }

        // Days
        for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(currentYear, currentMonth, day);
            const dateStr = localISODate(date);
            const isCompleted = record.days.has(dateStr);

            const today = new Date();
            const isToday = date.getDate() === today.getDate() &&
                date.getMonth() === today.getMonth() &&
                date.getFullYear() === today.getFullYear();

            // Remove highlight when completed (clean badge display)
            const showTodayHighlight = isToday && !isCompleted;

            days.push(
                <div
                    key={day}
                    className={`calendar-day-v2 ${showTodayHighlight ? 'today' : ''}`}
                >
                    <span
                        className={`${isCompleted ? 'sacred-day-badge' : 'day-number-v2'} ${showTodayHighlight ? 'today-number' : ''}`}
                        data-accent={isCompleted ? mysteryOfDay(dateStr) : undefined}
                    >
                        {day}
                    </span>
                </div>
            );
        }

        return days;
    };

    const goToPreviousMonth = () => setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
    const goToNextMonth = () => {
        const today = new Date();
        if (currentYear < today.getFullYear() || (currentYear === today.getFullYear() && currentMonth < today.getMonth())) {
            setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
        }
    };
    const canGoNext = () => {
        const today = new Date();
        return currentYear < today.getFullYear() || (currentYear === today.getFullYear() && currentMonth < today.getMonth());
    };

    return (
        <Dialog size="large" className="sacred-progress" title={t.title} closeLabel={t.close} onClose={onClose}>
            <p className="sacred-progress-date">
                {monthNames[language][currentMonth]} {currentDate.getDate()}, {currentYear}
            </p>

            {/* Enhanced Stats Cards */}
            <EnhancedStatsCards
                yearNumbers={yearNumbers(record, currentYear, until)}
                monthNumbers={monthNumbers(record, monthKey, until)}
                streak={runUntil(record, until)}
                year={currentYear}
                monthName={monthNames[language][currentMonth]}
                lastDayOfMonth={Number(lastDay.slice(8))}
                language={language}
            />

            {/* Calendar */}
            <div className="calendar-section-v2">
                <div className="calendar-header-v2">
                    <button className="month-nav-btn-v2" onClick={goToPreviousMonth} aria-label={t.previousMonth}><ChevronLeft size={20} /></button>

                    <div className="calendar-header-inline">
                        <h2 className="calendar-month-v2">
                            {monthNames[language][currentMonth].toUpperCase()}
                            {isArchiveView && <span className="text-sm opacity-75"> - {t.yearEnd}</span>}
                        </h2>

                        {/* Inline Year Selector */}
                        {availableYears.length > 1 && (
                            <select
                                value={selectedYear || currentYear}
                                onChange={(e) => {
                                    const year = parseInt(e.target.value);
                                    setSelectedYear(year);
                                    // Default to December for past years, current month for current year
                                    const today = new Date();
                                    const targetMonth = year < today.getFullYear() ? 11 : today.getMonth();
                                    setCurrentDate(new Date(year, targetMonth, 1));
                                }}
                                className="year-selector-inline"
                                aria-label={t.selectYear}
                            >
                                {availableYears.map(year => (
                                    <option key={year} value={year}>
                                        {year}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    <button className="month-nav-btn-v2" onClick={goToNextMonth} disabled={!canGoNext()} aria-label={t.nextMonth}><ChevronRight size={20} /></button>
                </div>
                <div className="calendar-grid-v2">
                    {dayNames[language].map((day, i) => (
                        <div key={i} className="calendar-day-header-v2">{day}</div>
                    ))}
                    {renderCalendar()}
                </div>
            </div>
        </Dialog>
    );
}
