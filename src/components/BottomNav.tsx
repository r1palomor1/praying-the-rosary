import { useLayoutEffect, useRef } from 'react';
import { CalendarCheck } from 'lucide-react';
import { Icon } from './ui/Icon';
import { useApp } from '../context/AppContext';
import './BottomNav.css';

interface BottomNavProps {
    activeTab: 'home' | 'progress' | 'mysteries' | 'prayers' | 'settings';
    onTabChange?: (tab: 'home' | 'progress' | 'mysteries' | 'prayers' | 'settings') => void;
    onStartPrayer: () => void;
    showProgress?: boolean; // true = show Progress icon, false = show Home icon
}

export function BottomNav({ activeTab, onTabChange, onStartPrayer, showProgress = false }: BottomNavProps) {
    const { language, currentMysterySet } = useApp();

    // The small player bar stands on it
    const nav = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const measure = () => document.documentElement.style.setProperty('--bottom-nav-height', `${nav.current?.getBoundingClientRect().height ?? 0}px`);
        const observer = new ResizeObserver(measure);
        measure();
        observer.observe(nav.current!);
        return () => observer.disconnect();
    }, []);

    const translations = {
        en: {
            home: 'Home',
            progress: 'Progress',
            mysteries: 'Mysteries',
            prayers: 'Prayers',
            start: 'Pray'
        },
        es: {
            home: 'Inicio',
            progress: 'Progreso',
            mysteries: 'Misterios',
            prayers: 'Oraciones',
            start: 'Rezar'
        }
    };

    const t = translations[language];

    const handleTabClick = (tab: 'home' | 'progress' | 'mysteries' | 'prayers' | 'settings') => {
        if (onTabChange) {
            onTabChange(tab);
        }
    };

    return (
        <nav ref={nav} className="bottom-nav" data-accent={currentMysterySet}>
            {/* First tab: Either Progress (on Home) or Home (on other pages) */}
            {showProgress ? (
                <button
                    className={`nav-tab ${activeTab === 'progress' ? 'active' : ''}`}
                    onClick={() => handleTabClick('progress')}
                    aria-label={t.progress}
                >
                    <CalendarCheck size={24} strokeWidth={2} />
                    <span className="nav-label">{t.progress}</span>
                </button>
            ) : (
                <button
                    className={`nav-tab ${activeTab === 'home' ? 'active' : ''}`}
                    onClick={() => handleTabClick('home')}
                    aria-label={t.home}
                >
                    <Icon name="home" size={24} />
                    <span className="nav-label">{t.home}</span>
                </button>
            )}

            <button
                className={`nav-tab ${activeTab === 'mysteries' ? 'active' : ''}`}
                onClick={() => handleTabClick('mysteries')}
                aria-label={t.mysteries}
            >
                <Icon name="mysteries" size={24} />
                <span className="nav-label">{t.mysteries}</span>
            </button>

            <button
                className={`nav-tab ${activeTab === 'prayers' ? 'active' : ''}`}
                onClick={() => handleTabClick('prayers')}
                aria-label={t.prayers}
            >
                <Icon name="prayers" size={24} />
                <span className="nav-label">{t.prayers}</span>
            </button>

            <button
                className="nav-tab start-action-tab"
                onClick={onStartPrayer}
                aria-label={t.start}
            >
                <Icon name="pray" size={24} />
                <span className="nav-label">{t.start}</span>
            </button>
        </nav>
    );
}
