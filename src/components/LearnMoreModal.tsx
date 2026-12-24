import React from 'react';
import { X, BookOpen, Heart, Lightbulb, Anchor, History, Sparkles } from 'lucide-react';
import { AIChatWindow } from './AIChatWindow';
import { useAI } from '../context/AIContext';
import './LearnMoreModal.css';
import { useBackToClose } from '../navigation/useBack';

export interface GlobalContent {
    title: string;
    theological_foundation: string;
    gospel_compendium: string;
}

export interface MysteryContent {
    mystery_name: string;
    mystery_number: number;
    title: string;
    meaning: string;
    scripture_primary: string;
    scripture_secondary: string;
    fruit: string;
    fruit_explanation: string;
    life_application: string;
    meditation: string;
    deeper_theology: string;
    historical_context: string;
    mary_and_christ_role: string;
    virtue_formation: string;
}

export type EducationalContent = GlobalContent | MysteryContent;

interface LearnMoreModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: EducationalContent | null;
    language: 'en' | 'es';
}

export function LearnMoreModal({ isOpen, onClose, data, language }: LearnMoreModalProps) {
    const { aiEnabled } = useAI();
    useBackToClose(isOpen && Boolean(data), onClose);
    const [activeTab, setActiveTab] = React.useState<'context' | 'reflection' | 'ai'>('context');

    // Reset tab when data changes
    React.useEffect(() => {
        setActiveTab('context');
    }, [data]);

    const isGlobal = (content: EducationalContent): content is GlobalContent => {
        return 'theological_foundation' in content;
    };

    const contextStr = React.useMemo(() => {
        if (!data) return '';
        if (isGlobal(data)) {
            return `Title: ${data.title}\n\nTheological Foundation: ${data.theological_foundation}\n\nGospel Compendium: ${data.gospel_compendium}`;
        } else {
            return `Mystery: ${data.title} (${data.mystery_name}, Decade ${data.mystery_number})\n\nMeaning: ${data.meaning}\n\nPrimary Scripture: ${data.scripture_primary}\n\nSecondary Scripture: ${data.scripture_secondary || ''}\n\nSpiritual Fruit: ${data.fruit}\n\nFruit Explanation: ${data.fruit_explanation}\n\nMeditation: ${data.meditation}\n\nDeeper Theology: ${data.deeper_theology}\n\nHistorical Context: ${data.historical_context}\n\nRole of Christ and Mary: ${data.mary_and_christ_role}\n\nVirtue Formation: ${data.virtue_formation}\n\nLife Application: ${data.life_application}`;
        }
    }, [data]);

    if (!isOpen || !data) return null;

    const t = language === 'es' ? {
        title: 'Profundizar',
        meaning: 'Significado',
        scripture: 'Sagradas Escrituras',
        fruit: 'Fruto Espiritual',
        meditation: 'Meditación',
        theology: 'Teología Profunda',
        application: 'Aplicación de Vida',
        history: 'Contexto Histórico',
        close: 'Cerrar'
    } : {
        title: 'Learn More',
        meaning: 'Meaning',
        scripture: 'Scripture',
        fruit: 'Spiritual Fruit',
        meditation: 'Meditation',
        theology: 'Deeper Theology',
        application: 'Life Application',
        history: 'Historical Context',
        close: 'Close'
    };

    if (isGlobal(data)) {
        return (
            <div className="learn-more-overlay" onClick={onClose}>
                <div className="learn-more-content" onClick={(e) => e.stopPropagation()}>
                    <header className="learn-more-header">
                        <div className="header-title-container">
                            <Lightbulb className="header-icon" size={24} />
                            <h2>{t.title}</h2>
                        </div>
                        <button className="btn-close-learn-more" onClick={onClose} aria-label={t.close}>
                            <X size={24} />
                        </button>
                    </header>
                    {aiEnabled ? (
                        <>
                            <div className="learn-more-tabs" style={{ paddingLeft: '1.5rem', paddingRight: '1.5rem', marginTop: '1rem', marginBottom: 0 }}>
                                <button
                                    className={`tab-button ${activeTab === 'context' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('context')}
                                >
                                    {language === 'es' ? 'Información' : 'Info'}
                                </button>
                                <button
                                    className={`tab-button ${activeTab === 'ai' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('ai')}
                                >
                                    {language === 'es' ? 'Chat IA' : 'AI Chat'}
                                </button>
                            </div>
                            <main className={`learn-more-body ${activeTab === 'ai' ? 'ai-chat-active' : ''}`}>
                                {activeTab === 'ai' ? (
                                    <AIChatWindow
                                        contextStr={contextStr}
                                        topicName={data.title}
                                        source="Rosary"
                                        language={language}
                                        initialMessage={
                                            language === 'es'
                                                ? `He leído la sección de: ${data.title}. ¿Sobre qué te gustaría reflexionar o hacer una pregunta?`
                                                : `I have read the section for: ${data.title}. What would you like to reflect on or ask a question about?`
                                        }
                                    />
                                ) : (
                                    <>
                                        <h1 className="mystery-title-large">{data.title}</h1>
                                        <section className="info-section">
                                            <div className="section-header">
                                                <Anchor size={20} />
                                                <h3>{language === 'es' ? 'Fundamento Teológico' : 'Theological Foundation'}</h3>
                                            </div>
                                            <p>{data.theological_foundation}</p>
                                        </section>
                                        <section className="info-section">
                                            <div className="section-header">
                                                <BookOpen size={20} />
                                                <h3>{language === 'es' ? 'Compendio del Evangelio' : 'Gospel Compendium'}</h3>
                                            </div>
                                            <p>{data.gospel_compendium}</p>
                                        </section>
                                    </>
                                )}
                            </main>
                        </>
                    ) : (
                        <main className="learn-more-body">
                            <h1 className="mystery-title-large">{data.title}</h1>
                            <section className="info-section">
                                <div className="section-header">
                                    <Anchor size={20} />
                                    <h3>{language === 'es' ? 'Fundamento Teológico' : 'Theological Foundation'}</h3>
                                </div>
                                <p>{data.theological_foundation}</p>
                            </section>
                            <section className="info-section">
                                <div className="section-header">
                                    <BookOpen size={20} />
                                    <h3>{language === 'es' ? 'Compendio del Evangelio' : 'Gospel Compendium'}</h3>
                                </div>
                                <p>{data.gospel_compendium}</p>
                            </section>
                        </main>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="learn-more-overlay" onClick={onClose}>
            <div className="learn-more-content mystery-mode" onClick={(e) => e.stopPropagation()}>
                <header className="learn-more-header">
                    <div className="header-title-container">
                        <Lightbulb className="header-icon" size={24} />
                        <h2>{t.title}</h2>
                    </div>
                    <button className="btn-close-learn-more" onClick={onClose} aria-label={t.close}>
                        <X size={24} />
                    </button>
                </header>

                <main className={`learn-more-body ${activeTab === 'ai' ? 'ai-chat-active' : ''}`}>
                    <h1 className="mystery-title-large">{data.title}</h1>

                    <div className="learn-more-tabs" style={{ marginBottom: activeTab === 'ai' ? '0' : '1.5rem' }}>
                        <button
                            className={`tab-button ${activeTab === 'context' ? 'active' : ''}`}
                            onClick={() => setActiveTab('context')}
                        >
                            {language === 'es' ? 'Contexto' : 'Context'}
                        </button>
                        <button
                            className={`tab-button ${activeTab === 'reflection' ? 'active' : ''}`}
                            onClick={() => setActiveTab('reflection')}
                        >
                            {language === 'es' ? 'Reflexión' : 'Reflection'}
                        </button>
                        {aiEnabled && (
                            <button
                                className={`tab-button ${activeTab === 'ai' ? 'active' : ''}`}
                                onClick={() => setActiveTab('ai')}
                            >
                                {language === 'es' ? 'Chat IA' : 'AI Chat'}
                            </button>
                        )}
                    </div>

                    {activeTab === 'context' && (
                        <div className="tab-content fade-in">
                            <section className="info-section highlight-section">
                                <p className="meaning-text">{data.meaning}</p>
                            </section>

                            <section className="info-section">
                                <div className="section-header">
                                    <BookOpen size={20} />
                                    <h3>{t.scripture}</h3>
                                </div>
                                <p>{data.scripture_primary}</p>
                                {data.scripture_secondary && (
                                    <p>{data.scripture_secondary}</p>
                                )}
                            </section>

                            <section className="info-section">
                                <div className="section-header">
                                    <History size={20} />
                                    <h3>{t.history}</h3>
                                </div>
                                <p>{data.historical_context}</p>
                            </section>

                            <section className="info-section">
                                <div className="section-header">
                                    <Anchor size={20} />
                                    <h3>{language === 'es' ? 'Rol de Cristo y María' : 'Role of Christ & Mary'}</h3>
                                </div>
                                <p>{data.mary_and_christ_role}</p>
                            </section>
                        </div>
                    )}

                    {activeTab === 'reflection' && (
                        <div className="tab-content fade-in">
                            <section className="info-section">
                                <div className="section-header">
                                    <Heart size={20} />
                                    <h3>{t.fruit}: {data.fruit}</h3>
                                </div>
                                <p>{data.fruit_explanation}</p>
                            </section>

                            <section className="info-section">
                                <div className="section-header">
                                    <Sparkles size={20} />
                                    <h3>{t.meditation}</h3>
                                </div>
                                <p>{data.meditation}</p>
                            </section>

                            <section className="info-section">
                                <div className="section-header">
                                    <Anchor size={20} />
                                    <h3>{t.theology}</h3>
                                </div>
                                <p>{data.deeper_theology}</p>
                            </section>

                            <section className="info-section application-section">
                                <h3>{t.application}</h3>
                                <p>{data.life_application}</p>
                                <div className="virtue-tag">
                                    <span className="label">{language === 'es' ? 'Virtud:' : 'Virtue:'}</span>
                                    <span className="value">{data.virtue_formation}</span>
                                </div>
                            </section>
                        </div>
                    )}

                    {activeTab === 'ai' && (
                        <AIChatWindow
                            contextStr={contextStr}
                            topicName={data.title}
                            source="Rosary"
                            language={language}
                            initialMessage={
                                language === 'es'
                                    ? `He leído la sección de: ${data.title}. ¿Sobre qué te gustaría reflexionar o hacer una pregunta?`
                                    : `I have read the section for: ${data.title}. What would you like to reflect on or ask a question about?`
                            }
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
