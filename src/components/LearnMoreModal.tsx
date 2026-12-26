import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Heart, Lightbulb, Anchor, History, Sparkles, type LucideIcon } from 'lucide-react';
import { AIChatWindow } from './AIChatWindow';
import { useAI } from '../context/AIContext';
import { SegmentedControl } from './ui/SegmentedControl';
import { Sheet } from './ui/Sheet';
import './LearnMoreModal.css';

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

const TEXT = {
    en: {
        title: 'Learn More', close: 'Close', parts: 'What to show',
        info: 'Info', context: 'Context', reflection: 'Reflection', ai: 'AI Chat',
        foundation: 'Theological Foundation', compendium: 'Gospel Compendium',
        scripture: 'Scripture', history: 'Historical Context', roles: 'Role of Christ & Mary',
        fruit: 'Spiritual Fruit', meditation: 'Meditation', theology: 'Deeper Theology', application: 'Life Application', virtue: 'Virtue:',
        greeting: (title: string) => `I have read the section for: ${title}. What would you like to reflect on or ask a question about?`,
    },
    es: {
        title: 'Profundizar', close: 'Cerrar', parts: 'Qué mostrar',
        info: 'Información', context: 'Contexto', reflection: 'Reflexión', ai: 'Chat IA',
        foundation: 'Fundamento Teológico', compendium: 'Compendio del Evangelio',
        scripture: 'Sagradas Escrituras', history: 'Contexto Histórico', roles: 'Rol de Cristo y María',
        fruit: 'Fruto Espiritual', meditation: 'Meditación', theology: 'Teología Profunda', application: 'Aplicación de Vida', virtue: 'Virtud:',
        greeting: (title: string) => `He leído la sección de: ${title}. ¿Sobre qué te gustaría reflexionar o hacer una pregunta?`,
    },
};

type Part = 'context' | 'reflection' | 'ai';

const isGlobal = (content: EducationalContent): content is GlobalContent => 'theological_foundation' in content;

function Section({ icon: Drawing, title, children }: { icon?: LucideIcon; title: string; children: ReactNode }) {
    return (
        <section className="learn-more-section">
            <h4>{Drawing && <Drawing size={20} aria-hidden="true" />}{title}</h4>
            {children}
        </section>
    );
}

interface LearnMoreModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: EducationalContent | null;
    language: 'en' | 'es';
}

export function LearnMoreModal({ isOpen, data, ...rest }: LearnMoreModalProps) {
    // Drawn anew for each mystery, so that it begins at its first part
    return isOpen && data ? <LearnMoreWindow key={data.title} data={data} {...rest} /> : null;
}

function LearnMoreWindow({ onClose, data, language }: { onClose: () => void; data: EducationalContent; language: 'en' | 'es' }) {
    const { aiEnabled } = useAI();
    const [part, setPart] = useState<Part>('context');
    const t = TEXT[language];

    const contextStr = useMemo(() => {
        if (isGlobal(data)) {
            return `Title: ${data.title}\n\nTheological Foundation: ${data.theological_foundation}\n\nGospel Compendium: ${data.gospel_compendium}`;
        } else {
            return `Mystery: ${data.title} (${data.mystery_name}, Decade ${data.mystery_number})\n\nMeaning: ${data.meaning}\n\nPrimary Scripture: ${data.scripture_primary}\n\nSecondary Scripture: ${data.scripture_secondary || ''}\n\nSpiritual Fruit: ${data.fruit}\n\nFruit Explanation: ${data.fruit_explanation}\n\nMeditation: ${data.meditation}\n\nDeeper Theology: ${data.deeper_theology}\n\nHistorical Context: ${data.historical_context}\n\nRole of Christ and Mary: ${data.mary_and_christ_role}\n\nVirtue Formation: ${data.virtue_formation}\n\nLife Application: ${data.life_application}`;
        }
    }, [data]);

    const parts: { value: Part; name: string }[] = [
        { value: 'context', name: isGlobal(data) ? t.info : t.context },
        ...(isGlobal(data) ? [] : [{ value: 'reflection' as const, name: t.reflection }]),
        ...(aiEnabled ? [{ value: 'ai' as const, name: t.ai }] : []),
    ];

    return (
        <Sheet
            height="tall"
            className={`learn-more ${part === 'ai' ? 'learn-more-chat' : ''}`}
            title={<><Lightbulb size={22} color="var(--accent-text)" aria-hidden="true" />{t.title}</>}
            closeLabel={t.close}
            onClose={onClose}
            step={part}
            bar={parts.length > 1 && <SegmentedControl label={t.parts} options={parts} value={part} onChange={setPart} />}
        >
            {part === 'ai' ? (
                <AIChatWindow contextStr={contextStr} topicName={data.title} source="Rosary" language={language} initialMessage={t.greeting(data.title)} />
            ) : (
                <>
                    <h3 className="learn-more-title">{data.title}</h3>
                    {isGlobal(data) ? (
                        <>
                            <Section icon={Anchor} title={t.foundation}><p>{data.theological_foundation}</p></Section>
                            <Section icon={BookOpen} title={t.compendium}><p>{data.gospel_compendium}</p></Section>
                        </>
                    ) : part === 'context' ? (
                        <>
                            <p className="learn-more-meaning">{data.meaning}</p>
                            <Section icon={BookOpen} title={t.scripture}>
                                <p>{data.scripture_primary}</p>
                                {data.scripture_secondary && <p>{data.scripture_secondary}</p>}
                            </Section>
                            <Section icon={History} title={t.history}><p>{data.historical_context}</p></Section>
                            <Section icon={Anchor} title={t.roles}><p>{data.mary_and_christ_role}</p></Section>
                        </>
                    ) : (
                        <>
                            <Section icon={Heart} title={`${t.fruit}: ${data.fruit}`}><p>{data.fruit_explanation}</p></Section>
                            <Section icon={Sparkles} title={t.meditation}><p>{data.meditation}</p></Section>
                            <Section icon={Anchor} title={t.theology}><p>{data.deeper_theology}</p></Section>
                            <Section title={t.application}>
                                <p>{data.life_application}</p>
                                <p className="learn-more-virtue"><span>{t.virtue}</span> {data.virtue_formation}</p>
                            </Section>
                        </>
                    )}
                </>
            )}
        </Sheet>
    );
}
