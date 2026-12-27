import type { ReactNode } from 'react';
import { BookOpen, ChevronRight, Flame, Gauge, Highlighter, LayoutTemplate, Settings, Volume2, type LucideIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useIntentions } from '../services/intentions';
import { SegmentedControl } from './ui/SegmentedControl';
import { Sheet } from './ui/Sheet';
import { Slider } from './ui/Slider';
import { Toggle } from './ui/Toggle';
import './PrayerOptionsSheet.css';

interface PrayerOptionsSheetProps {
    isPlaying: boolean;
    onToggleAudio: () => void;
    /** Undefined where the text cannot be hidden. */
    isTextShown?: boolean;
    onTextShownChange: (isShown: boolean) => void;
    isHighlighting: boolean;
    onHighlightingChange: (isOn: boolean) => void;
    onIntentions: () => void;
    onAllSettings: () => void;
    onClose: () => void;
}

const WORDS = {
    en: {
        title: 'Prayer options', close: 'Close', on: 'On', off: 'Off', voice: 'Continuous mode', text: 'Prayer text', shown: 'Shown', hidden: 'Hidden', highlighting: 'Highlighting',
        layout: 'Layout', cinematic: 'Cinematic', classic: 'Classic', speed: 'Playback speed', intentions: 'Your intentions', none: 'None yet', active: (count: number) => (count === 1 ? 'You pray for 1' : `You pray for ${count}`), settings: 'All settings', settingsAbout: 'Language, voices, text size and more',
        gestures: 'Swipe left for the next prayer, and right for the one before. With the text hidden and the voice silent, a tap on the picture also goes to the next one.',
    },
    es: {
        title: 'Opciones de oración', close: 'Cerrar', on: 'Activado', off: 'Desactivado', voice: 'Modo continuo', text: 'Texto de la oración', shown: 'Visible', hidden: 'Oculto', highlighting: 'Resaltado',
        layout: 'Diseño', cinematic: 'Inmersivo', classic: 'Clásico', speed: 'Velocidad de reproducción', intentions: 'Tus intenciones', none: 'Todavía ninguna', active: (count: number) => (count === 1 ? 'Rezas por 1' : `Rezas por ${count}`), settings: 'Toda la configuración', settingsAbout: 'Idioma, voces, tamaño del texto y más',
        gestures: 'Desliza a la izquierda para la oración siguiente, y a la derecha para la anterior. Con el texto oculto y la voz en silencio, un toque en la imagen también pasa a la siguiente.',
    },
};

/** What an option is called, and how it is set now. */
function Name({ icon: Drawing, name, now }: { icon: LucideIcon; name: string; now: ReactNode }) {
    return (
        <>
            <Drawing size={22} aria-hidden="true" />
            <span className="prayer-option-name"><b>{name}</b><small>{now}</small></span>
        </>
    );
}

/** Everything that can be set while praying, each with its name and how it is set now. */
export function PrayerOptionsSheet({ isPlaying, onToggleAudio, isTextShown, onTextShownChange, isHighlighting, onHighlightingChange, onIntentions, onAllSettings, onClose }: PrayerOptionsSheetProps) {
    const { language, mysteryLayout, setMysteryLayout, speechRate, setSpeechRate } = useApp();
    const praysFor = useIntentions().filter(({ state }) => state === 'active').length;
    const t = WORDS[language];
    const speed = `${Math.round(speechRate * 100)}%`;
    return (
        <Sheet className="prayer-options" title={t.title} closeLabel={t.close} onClose={onClose}>
            <label className="prayer-option">
                <Name icon={Volume2} name={t.voice} now={isPlaying ? t.on : t.off} />
                <Toggle checked={isPlaying} onChange={onToggleAudio} />
            </label>
            {isTextShown !== undefined && (
                <label className="prayer-option">
                    <Name icon={BookOpen} name={t.text} now={isTextShown ? t.shown : t.hidden} />
                    <Toggle checked={isTextShown} onChange={onTextShownChange} />
                </label>
            )}
            <label className="prayer-option">
                <Name icon={Highlighter} name={t.highlighting} now={isHighlighting ? t.on : t.off} />
                <Toggle checked={isHighlighting} onChange={onHighlightingChange} />
            </label>
            <div className="prayer-option">
                <Name icon={LayoutTemplate} name={t.layout} now={t[mysteryLayout]} />
                <div className="prayer-option-choice">
                    <SegmentedControl
                        label={t.layout}
                        options={[{ value: 'cinematic', name: t.cinematic }, { value: 'classic', name: t.classic }]}
                        value={mysteryLayout}
                        onChange={setMysteryLayout}
                    />
                </div>
            </div>
            <div className="prayer-option">
                <Name icon={Gauge} name={t.speed} now={speed} />
                <div className="prayer-option-choice">
                    <Slider label={t.speed} min={0.5} max={1.5} step={0.05} value={speechRate} valueText={speed} onChange={setSpeechRate} />
                </div>
            </div>
            <button type="button" className="prayer-option" onClick={onIntentions}>
                <Name icon={Flame} name={t.intentions} now={praysFor > 0 ? t.active(praysFor) : t.none} />
                <ChevronRight size={22} aria-hidden="true" />
            </button>
            <button type="button" className="prayer-option" onClick={onAllSettings}>
                <Name icon={Settings} name={t.settings} now={t.settingsAbout} />
                <ChevronRight size={22} aria-hidden="true" />
            </button>
            <p className="prayer-options-gestures">{t.gestures}</p>
        </Sheet>
    );
}
