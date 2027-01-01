import { Flame, Calendar } from 'lucide-react';
import type { PeriodNumbers, YearNumbers } from '../utils/prayerRecord';
import './EnhancedStatsCards.css';

interface EnhancedStatsCardsProps {
    /** Up to the month that is shown. */
    yearNumbers: YearNumbers;
    monthNumbers: PeriodNumbers;
    /** Days in a row, also over the first of a month and over New Year. */
    streak: number;
    year: number;
    monthName: string;
    lastDayOfMonth: number;
    language: 'en' | 'es';
}

const TEXT = {
    en: {
        ytd: 'YEAR TO DATE',
        mtd: 'CURRENT MONTH',
        total: 'Total Prayers',
        monthly: 'Monthly Prayers',
        longestStreak: 'Longest Streak',
        activeStreak: 'Active Streak',
        annualGoal: 'Annual Goal',
        monthlyGoal: 'Monthly Goal',
        days: 'Days',
        daysLeft: 'Days Left',
        keepGoing: 'Keep it going!',
        target: (days: number, day: number, month: string) => `Target: ${days} days by ${month.slice(0, 3)} ${day}`,
        december: 'December',
    },
    es: {
        ytd: 'AÑO HASTA LA FECHA',
        mtd: 'MES ACTUAL',
        total: 'Oraciones Totales',
        monthly: 'Oraciones Mensuales',
        longestStreak: 'Racha Más Larga',
        activeStreak: 'Racha Activa',
        annualGoal: 'Meta Anual',
        monthlyGoal: 'Meta Mensual',
        days: 'Días',
        daysLeft: 'Días Restantes',
        keepGoing: '¡Sigue así!',
        target: (days: number, day: number, month: string) => `Meta: ${days} días hasta el ${day} de ${month.slice(0, 3).toLowerCase()}`,
        december: 'Diciembre',
    },
};

/** The numbers in the window of Sacred Prayers. Those of the Rosary are on the Progress page. */
export function EnhancedStatsCards({ yearNumbers, monthNumbers, streak, year, monthName, lastDayOfMonth, language }: EnhancedStatsCardsProps) {
    const t = TEXT[language];
    return (
        <div className="enhanced-stats-container-v2">
            {/* YTD Section */}
            <div className="stats-section ytd-section">
                <div className="section-header">
                    <Calendar size={18} />
                    <h3>{t.ytd}</h3>
                </div>

                <div className="stats-row">
                    <div className="stat-col">
                        <span className="stat-label">{t.total}</span>
                        <span className="stat-value">{yearNumbers.total}</span>
                        {yearNumbers.beforeUntilNow > 0 && <span className="stat-sublabel">{year - 1}: {yearNumbers.beforeUntilNow}</span>}
                    </div>

                    <div className="stat-col divider-left">
                        <span className="stat-label">{t.longestStreak}</span>
                        <div className="stat-value-group">
                            <span className="stat-value">{yearNumbers.longest}</span>
                            <span className="stat-unit">{t.days}</span>
                        </div>
                    </div>

                    <div className="stat-col divider-left">
                        <div className="goal-header-inline">
                            <span className="stat-label">{t.annualGoal}</span>
                            <span className="goal-percent">{yearNumbers.percent}%</span>
                        </div>
                        <div className="progress-bar">
                            <div className="progress-fill ytd-fill" style={{ width: `${yearNumbers.percent}%` }}></div>
                        </div>
                        <div className="goal-details-stacked">
                            <span>{t.daysLeft}: {yearNumbers.daysLeft}</span>
                            <span>{t.target(yearNumbers.goal, 31, t.december)}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* MTD Section */}
            <div className="stats-section mtd-section">
                <div className="section-header">
                    <Calendar size={18} />
                    <h3>{t.mtd}</h3>
                </div>

                <div className="stats-row">
                    <div className="stat-col">
                        <span className="stat-label">{t.monthly}</span>
                        <span className="stat-value">{monthNumbers.total}</span>
                        {monthNumbers.before > 0 && <span className="stat-sublabel">{year - 1}: {monthNumbers.before}</span>}
                    </div>

                    <div className="stat-col divider-left">
                        <span className="stat-label">{t.activeStreak}</span>
                        <div className="stat-value-group">
                            <span className="stat-value">{streak}</span>
                            <span className="stat-unit">{t.days}</span>
                        </div>
                        {streak > 0 && (
                            <div className="streak-encouragement">
                                <Flame size={14} className="flame-icon" />
                                <span>{t.keepGoing}</span>
                            </div>
                        )}
                    </div>

                    <div className="stat-col divider-left">
                        <div className="goal-header-inline">
                            <span className="stat-label">{t.monthlyGoal}</span>
                            <span className="goal-percent">{monthNumbers.percent}%</span>
                        </div>
                        <div className="progress-bar">
                            <div className="progress-fill mtd-fill" style={{ width: `${monthNumbers.percent}%` }}></div>
                        </div>
                        <div className="goal-details-stacked">
                            <span>{t.daysLeft}: {monthNumbers.daysLeft}</span>
                            <span>{t.target(monthNumbers.goal, lastDayOfMonth, monthName)}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
