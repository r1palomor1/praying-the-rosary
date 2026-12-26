import { useApp } from '../context/AppContext';
import { mysterySets } from '../data/mysteries';
import { findUnfinishedRosary, partOfRosary, type RosaryPart, type UnfinishedRosary } from '../utils/unfinishedRosary';
import './ResumeCard.css';

interface ResumeCardProps {
    onContinue: (unfinished: UnfinishedRosary) => void;
    onStartTodays: (unfinished: UnfinishedRosary) => void;
}

const TEXTS = {
    en: {
        lastNight: "Continue last night's Rosary",
        earlier: 'Continue your unfinished Rosary',
        continue: 'Continue',
        startTodays: "Start today's",
        parts: { opening: 'opening prayers', closing: 'closing prayers', 1: '1st decade', 2: '2nd decade', 3: '3rd decade', 4: '4th decade', 5: '5th decade' },
    },
    es: {
        lastNight: 'Continuar el Rosario de anoche',
        earlier: 'Continuar tu Rosario sin terminar',
        continue: 'Continuar',
        startTodays: 'Empezar el de hoy',
        parts: { opening: 'oraciones iniciales', closing: 'oraciones finales', 1: 'primera decena', 2: 'segunda decena', 3: 'tercera decena', 4: 'cuarta decena', 5: 'quinta decena' },
    },
} satisfies Record<string, { parts: Record<RosaryPart, string>; [text: string]: unknown }>;

/** Offers the Rosary left unfinished on an earlier day. Shows nothing when there is none. */
export function ResumeCard({ onContinue, onStartTodays }: ResumeCardProps) {
    const { language } = useApp();
    const unfinished = findUnfinishedRosary();
    if (!unfinished) return null;

    const t = TEXTS[language];
    const mystery = mysterySets.find(({ type }) => type === unfinished.mysteryType)?.name[language].replace(/^(The|Los) /, '');

    return (
        <section className="glass-card resume-card" data-accent={unfinished.mysteryType} aria-labelledby="resume-card-title">
            <h2 id="resume-card-title" className="resume-card-title">{unfinished.lastNight ? t.lastNight : t.earlier}</h2>
            <p className="resume-card-place">{mystery}, {t.parts[partOfRosary(unfinished)]}</p>
            <div className="resume-card-actions">
                <button className="resume-card-btn resume-card-btn-main" onClick={() => onContinue(unfinished)}>{t.continue}</button>
                <button className="resume-card-btn" onClick={() => onStartTodays(unfinished)}>{t.startTodays}</button>
            </div>
        </section>
    );
}
