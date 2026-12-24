import { useApp } from '../context/AppContext';
import { startAt } from '../navigation/appHistory';
import type { Language } from '../types';
import { deviceLanguage } from '../utils/firstLanguage';
import './LanguageSelector.css';

const OPTIONS: { language: Language; flag: string; name: string }[] = [
    { language: 'en', flag: '🇺🇸', name: 'English' },
    { language: 'es', flag: '🇪🇸', name: 'Español' },
];

/** Only for someone who opens the app for the first time. The language of their phone is already marked. */
export function LanguageSelector() {
    const { setLanguage } = useApp();
    const suggested = deviceLanguage();

    const handleLanguageSelect = (language: Language) => {
        setLanguage(language);
        startAt('prayer-selection');
    };

    return (
        <main className="language-selector-container">
            <div className="language-selector-content">
                <h1 className="language-selector-title" lang="en">Welcome to Praying the Rosary</h1>
                <p className="language-selector-subtitle" lang="es">Bienvenido a Rezando el Rosario</p>

                <div className="language-options">
                    {OPTIONS.map(({ language, flag, name }) => (
                        <button
                            key={language}
                            lang={language}
                            className={`language-option ${language === suggested ? 'language-option-suggested' : ''}`}
                            autoFocus={language === suggested}
                            onClick={() => handleLanguageSelect(language)}
                        >
                            <span className="language-flag" aria-hidden="true">{flag}</span>
                            <span className="language-name">{name}</span>
                        </button>
                    ))}
                </div>
            </div>
        </main>
    );
}
