import { Volume2, VolumeX } from 'lucide-react';
import type { AnnouncementPart } from '../engine/prayerSession';
import type { Announcement } from '../types';
import { ResponsiveImage } from './ResponsiveImage';
import './shared/Beads.css';
import './CinematicMysteryView.css';
import { LitanyRow, type HeardInLitany } from './shared/LitanyRow';

interface CinematicMysteryViewProps {
    currentStep: any;
    decadeInfo: any;
    showPrayerText: boolean;
    language: 'en' | 'es';
    renderTextWithHighlighting: (text: string, sentenceOffset?: number) => any;
    getSentences: (text: string) => string[];
    spokenIndex: number;
    revealedRows: number[];
    announceFruitDuringDecades: boolean;
    onAnnounceFruitToggle: (enabled: boolean) => void;
    /** How much of the mystery is shown. The older player shows and says all of it. */
    announcement?: Announcement;
    /** The part of the announcement that is being said. */
    spokenPart?: AnnouncementPart;
    /** The words of the Litany that a recording says now. */
    heardInLitany?: HeardInLitany | null;
}

export function CinematicMysteryView({
    currentStep,
    decadeInfo,
    showPrayerText,
    language,
    renderTextWithHighlighting,
    getSentences,
    spokenIndex,
    revealedRows,
    announceFruitDuringDecades,
    onAnnounceFruitToggle,
    announcement = 'full',
    spokenPart = 'reflection',
    heardInLitany = null
}: CinematicMysteryViewProps) {
    // CRITICAL: Use correct prayer type strings (fixed from original)
    const isIntroPrayer = ['sign_of_cross_start', 'opening_invocation', 'act_of_contrition',
        'apostles_creed', 'invocation_holy_spirit', 'intention_placeholder'].includes(currentStep.type);
    const isClosingPrayer = ['final_jaculatory_start', 'final_hail_mary_intro', 'hail_holy_queen',
        'closing_under_your_protection', 'final_collect', 'sign_of_cross_end'].includes(currentStep.type);
    const isReflection = currentStep.type === 'decade_announcement';
    const isLitany = currentStep.type === 'litany_of_loreto';
    const decadePrayerTypes = [
        'decade_our_father', 'decade_hail_mary', 'decade_glory_be', 'decade_jaculatory', 'fatima_prayer',
        'our_father', 'hail_mary', 'glory_be', 'jaculatory' // Sacred Prayers use these types
    ];
    const isDecadePrayer = decadePrayerTypes.includes(currentStep.type);

    const t = language === 'es' ? {
        reflection: 'REFLEXIÓN',
        fruit: 'FRUTO: ',
        repeatResponse: 'Repetir respuesta de oración:',
        prayForUs: 'Ruega por nosotros'
    } : {
        reflection: 'REFLECTION',
        fruit: 'FRUIT: ',
        repeatResponse: 'Repeat prayer response:',
        prayForUs: 'Pray for us'
    };

    // Get image URL
    const imageUrl = decadeInfo?.imageUrl || currentStep.imageUrl;


    // LITANY - Progressive reveal with fade-in
    if (isLitany && currentStep.litanyData) {
        const data = currentStep.litanyData;

        // Helper to render a row with alternating background (full call and response)
        const renderRow = (call: string, response: string, index: number, globalIndex: number) => {
            if (!revealedRows.includes(globalIndex)) return null;
            return <LitanyRow key={`${index}-${globalIndex}`} row={globalIndex} call={call} response={response} isSpoken={spokenIndex === globalIndex} heard={heardInLitany} />;
        };

        // Helper to render call-only row (for Mary invocations after the first)
        const renderCallOnly = (call: string, index: number, globalIndex: number) => {
            if (!revealedRows.includes(globalIndex)) return null;
            return <LitanyRow key={`${index}-${globalIndex}`} row={globalIndex} call={call} isSpoken={spokenIndex === globalIndex} heard={heardInLitany} />;
        };

        let globalCount = 0;

        return (
            <div className="cinematic-container">
                {/* 4-Layer Background System */}
                <div className="cinematic-background">
                    {imageUrl && (
                        <>
                            <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                            <ResponsiveImage imageUrl={imageUrl} alt={currentStep.title} className="cinematic-image" loading="lazy" />
                        </>
                    )}
                    <div className="cinematic-overlay"></div>
                </div>

                <div className="cinematic-content">
                    <main className="cinematic-main">
                        <div className="prayer-section litany-container-new">
                            <h2 className="litany-title-new">{(currentStep.title || '').toUpperCase()}</h2>

                            <div className="litany-list-new">
                                {data.initial_petitions.map((item: any, i: number) => renderRow(item.call, item.response, i, globalCount++))}

                                {data.trinity_invocations.map((item: any, i: number) => renderRow(item.call, item.response, i, globalCount++))}

                                {/* Instruction reminder before Mary invocations - only show when we reach this section */}
                                {revealedRows.some(row => row >= 9) && (
                                    <div className="litany-reminder">
                                        ({t.repeatResponse} <span className="litany-reminder-highlight">{t.prayForUs}</span>)
                                    </div>
                                )}

                                {/* Mary Invocations - Show first one fully, then only calls */}
                                {data.mary_invocations.map((item: any, i: number) => {
                                    const response = item.response || t.prayForUs;
                                    if (i === 0) {
                                        return renderRow(item.call, response, i, globalCount++);
                                    } else {
                                        return renderCallOnly(item.call, i, globalCount++);
                                    }
                                })}

                                {data.agnus_dei.map((item: any, i: number) => renderRow(item.call, item.response, i, globalCount++))}

                                {data.closing.map((item: { call: string; response: string }, i: number) => renderRow(item.call, item.response, i, globalCount++))}
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // The announced mystery: Scripture, meditation and fruit, in the order in which they are said
    if (isReflection) {
        return (
            <div className="cinematic-container">
                {/* 4-Layer Background System */}
                <div className="cinematic-background">
                    {imageUrl && (
                        <>
                            <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                            <ResponsiveImage imageUrl={imageUrl} alt={currentStep.title} className="cinematic-image" loading="lazy" />
                        </>
                    )}
                    <div className="cinematic-overlay-darker"></div>
                </div>

                {/* CRITICAL: always visible (exception to text toggle) - no text-hidden class */}
                <div className="cinematic-content">
                    <main className="cinematic-main">
                        <div className="text-center space-y-6">
                            {announcement !== 'short' && decadeInfo?.scripture && (
                                <div className="space-y-4">
                                    <h3 className="cinematic-title">{decadeInfo.scripture.reference.toUpperCase()}</h3>
                                    <div className="max-w-2xl mx-auto px-6">
                                        <p className="cinematic-text">
                                            {spokenPart === 'scripture' ? renderTextWithHighlighting(decadeInfo.scripture.text) : decadeInfo.scripture.text}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {announcement === 'full' && (
                                <div className="space-y-4">
                                    <h3 className="cinematic-title">{t.reflection}</h3>
                                    <div className="max-w-2xl mx-auto px-6">
                                        <p className="cinematic-text">
                                            {spokenPart === 'reflection' ? renderTextWithHighlighting(currentStep.text) : currentStep.text}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {decadeInfo?.fruit && (
                                <div className="cinematic-fruit-label">
                                    <span>{t.fruit}</span>
                                    <span>{decadeInfo.fruit.toUpperCase()}</span>
                                </div>
                            )}
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // INTRO PRAYERS
    if (isIntroPrayer && imageUrl) {
        return (
            <div className="cinematic-container">
                {/* 4-Layer Background System */}
                <div className="cinematic-background">
                    <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                    <ResponsiveImage imageUrl={imageUrl} alt={currentStep.title} className="cinematic-image" loading="lazy" />
                    <div className="cinematic-overlay-darker"></div>
                </div>

                <div className={`cinematic-content ${!showPrayerText ? 'text-hidden' : ''}`}>
                    <main className="cinematic-main flex flex-col h-full">
                        <div className="text-center space-y-4">
                            {/* CRITICAL: Title always visible */}
                            <h1 className="cinematic-title">
                                {(currentStep.title || '').toUpperCase()}
                            </h1>

                            {/* CRITICAL: Only hide text, not title */}
                            <div className="max-w-2xl mx-auto px-6">
                                <p className="cinematic-text">
                                    {renderTextWithHighlighting(currentStep.text)}
                                </p>
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // CLOSING PRAYERS
    if (isClosingPrayer && imageUrl) {
        return (
            <div className="cinematic-container">
                {/* 4-Layer Background System */}
                <div className="cinematic-background">
                    <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                    <ResponsiveImage imageUrl={imageUrl} alt={currentStep.title} className="cinematic-image" loading="lazy" />
                    <div className="cinematic-overlay-darker"></div>
                </div>

                <div className={`cinematic-content ${!showPrayerText ? 'text-hidden' : ''}`}>
                    <main className="cinematic-main flex flex-col h-full">
                        <div className="text-center space-y-4">
                            {/* CRITICAL: Title always visible */}
                            <h1 className="cinematic-title">
                                {(currentStep.title || '').toUpperCase()}
                            </h1>

                            <div className="max-w-2xl mx-auto px-6">
                                {/* Handle Final Hail Marys with two parts */}
                                {currentStep.type === 'final_hail_mary_intro' ? (
                                    (() => {
                                        const parts = currentStep.text.split('\n\n');
                                        const part0Sentences = getSentences(parts[0]);
                                        const sentenceOffset = part0Sentences.length;
                                        return (
                                            <>
                                                <p className="cinematic-text">
                                                    {renderTextWithHighlighting(parts[0])}
                                                </p>
                                                {parts[1] && (
                                                    <p className="cinematic-text mt-4">
                                                        {renderTextWithHighlighting(parts[1], sentenceOffset)}
                                                    </p>
                                                )}
                                            </>
                                        );
                                    })()
                                ) : (
                                    <p className="cinematic-text">
                                        {renderTextWithHighlighting(currentStep.text)}
                                    </p>
                                )}
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // DECADE PRAYERS (Our Father, Hail Mary, Glory Be, etc.)
    if (isDecadePrayer) {
        return (
            <div className="cinematic-container">
                {/* 4-Layer Background System */}
                <div className="cinematic-background">
                    {imageUrl && (
                        <>
                            <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                            <ResponsiveImage imageUrl={imageUrl} alt={decadeInfo?.title || currentStep.title} className="cinematic-image" loading="lazy" />
                        </>
                    )}
                    <div className="cinematic-overlay"></div>
                </div>

                <div className={`cinematic-content ${!showPrayerText ? 'text-hidden' : ''}`}>
                    <main className="cinematic-main">
                        <div className="text-center space-y-4">
                            {/* Title and Fruit grouped together - ALWAYS VISIBLE */}
                            <div className="space-y-2">
                                <h1 className="cinematic-title">
                                    {(currentStep.title || '').toUpperCase()}
                                </h1>

                                {/* Show Fruit for ALL decade prayers, but only show speaker icon on Hail Marys */}
                                {currentStep.decadeNumber && decadeInfo?.fruit && (
                                    <div className="cinematic-fruit-label">
                                        {/* Only show speaker toggle on Hail Mary prayers */}
                                        {(currentStep.type === 'decade_hail_mary' || currentStep.type === 'hail_mary') && (
                                            announceFruitDuringDecades ? (
                                                <Volume2
                                                    size={18}
                                                    onClick={() => onAnnounceFruitToggle(false)}
                                                    style={{ marginRight: '8px', cursor: 'pointer', color: '#a855f7', display: 'inline-block', verticalAlign: 'middle' }}
                                                    aria-label={language === 'es' ? 'Desactivar anuncios de fruto' : 'Disable fruit announcements'}
                                                />
                                            ) : (
                                                <VolumeX
                                                    size={18}
                                                    onClick={() => onAnnounceFruitToggle(true)}
                                                    style={{ marginRight: '8px', cursor: 'pointer', color: '#94a3b8', opacity: 0.6, display: 'inline-block', verticalAlign: 'middle' }}
                                                    aria-label={language === 'es' ? 'Activar anuncios de fruto' : 'Enable fruit announcements'}
                                                />
                                            )
                                        )}
                                        <span>{t.fruit}</span>
                                        <span>{decadeInfo.fruit.toUpperCase()}</span>
                                    </div>
                                )}
                            </div>

                            {/* Prayer text - can be hidden */}
                            <div className="max-w-2xl mx-auto px-6">
                                {/* Handle Hail Marys with two parts (call and response) */}
                                {currentStep.type === 'decade_hail_mary' ? (
                                    (() => {
                                        const parts = currentStep.text.split('\n\n');
                                        const part0Sentences = getSentences(parts[0]);
                                        const sentenceOffset = part0Sentences.length;
                                        return (
                                            <>
                                                <p className="cinematic-text">
                                                    {renderTextWithHighlighting(parts[0])}
                                                </p>
                                                {parts[1] && (
                                                    <p className="cinematic-text mt-4">
                                                        {renderTextWithHighlighting(parts[1], sentenceOffset)}
                                                    </p>
                                                )}
                                            </>
                                        );
                                    })()
                                ) : (
                                    <p className="cinematic-text">
                                        {renderTextWithHighlighting(currentStep.text)}
                                    </p>
                                )}
                            </div>
                        </div>
                    </main>
                </div>

                {/* CRITICAL FIX: Bead Counter OUTSIDE cinematic-main, positioned at bottom 15% */}
                {currentStep.type === 'decade_hail_mary' && currentStep.hailMaryNumber && (
                    <div className="bead-counter cinematic-bead-counter">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((bead) => (
                            <div
                                key={bead}
                                className={`bead ${bead <= currentStep.hailMaryNumber! ? 'bead-active' : ''}`}
                            >
                                {bead <= currentStep.hailMaryNumber! && (
                                    <span className="bead-number">{bead}</span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    // DEFAULT RENDERING
    return (
        <div className="cinematic-container">
            <div className="cinematic-background">
                {imageUrl && (
                    <>
                        <ResponsiveImage imageUrl={imageUrl} className="cinematic-bg-blur" alt="" />
                        <ResponsiveImage imageUrl={imageUrl} alt={currentStep.title} className="cinematic-image" loading="lazy" />
                    </>
                )}
                <div className="cinematic-overlay"></div>
            </div>

            <div className={`cinematic-content ${!showPrayerText ? 'text-hidden' : ''}`}>
                <main className="cinematic-main">
                    <p className="cinematic-text">
                        {renderTextWithHighlighting(currentStep.text)}
                    </p>
                </main>
            </div>
        </div>
    );
}
