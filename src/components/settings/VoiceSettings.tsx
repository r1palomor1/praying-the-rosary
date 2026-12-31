import { useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { SpeechPlayer } from '../../audio/speechPlayer';
import { useApp } from '../../context/AppContext';
import { hailMary } from '../../engine/rosaryScript';
import type { Language } from '../../types';
import type { SpeakerRole } from '../../utils/phoneVoices';
import { ttsManager } from '../../utils/ttsManager';
import { Button } from '../ui/Button';
import { DataWindow } from './DataWindow';
import { ReadingVoiceSettings } from './ReadingVoiceSettings';
import { voiceText } from './voiceText';
import './AudioWindows.css';

/** Which voices say the Rosary, and which of this device's voices say everything else. */
export function VoiceSettings({ onClose, language }: { onClose: () => void; language: Language }) {
    const t = voiceText[language];
    const { prayerVoice, setPrayerVoice, voiceNames, setVoiceNames, speechRate } = useApp();
    const [player] = useState(() => new SpeechPlayer('app'));
    useEffect(() => () => player.stop(), [player]);

    // Some browsers only know their voices a moment later
    const [known, setKnown] = useState(0);
    useEffect(() => {
        const synth = window.speechSynthesis as SpeechSynthesis | undefined;
        const update = () => setKnown((count) => count + 1);
        synth?.addEventListener?.('voiceschanged', update);
        return () => synth?.removeEventListener?.('voiceschanged', update);
    }, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `known` says that the device has other voices now
    const voices = useMemo(() => ({ leader: ttsManager.listVoices(language, 'leader'), response: ttsManager.listVoices(language, 'response') }), [language, known]);

    const choose = (role: SpeakerRole, name: string) => {
        player.stop();
        const names = { ...voiceNames[language], [role]: name || undefined };
        const chosen = { ...voiceNames, [language]: JSON.parse(JSON.stringify(names)) as typeof names };
        ttsManager.setVoiceNames(chosen); // At once, for "Listen"
        setVoiceNames(chosen);
    };
    const listen = (role: SpeakerRole) => {
        const phrase = hailMary(language)[role === 'leader' ? 0 : 1];
        player.stop();
        player.say(phrase, { language, rate: speechRate, continues: false }, { onEnd: () => player.stop(), onLost: () => player.stop() });
    };

    return (
        <DataWindow title={t.title} onClose={onClose} language={language}>
            <fieldset className="import-choice">
                <legend>{t.rosary}</legend>
                {(['recorded', 'phone'] as const).map((voice) => (
                    <label key={voice} className={`import-card ${prayerVoice === voice ? 'active' : ''}`}>
                        <input type="radio" name="prayer-voice" checked={prayerVoice === voice} onChange={() => setPrayerVoice(voice)} />
                        <span><strong>{t.voices[voice].name}</strong>{t.voices[voice].about}</span>
                    </label>
                ))}
            </fieldset>
            <ReadingVoiceSettings language={language} />
            <section className="audio-window-part">
                <h3>{t.device}</h3>
                <p>{t.about}</p>
                {voices.leader.length === 0 ? <p>{t.none}</p> : (['leader', 'response'] as const).map((role) => {
                    const chosen = voiceNames[language]?.[role] ?? '';
                    const isHere = voices[role].some(({ name }) => name === chosen);
                    return (
                        <div key={role} className="voice-choice">
                            <label>
                                <span>{t.roles[role]}</span>
                                <select value={isHere ? chosen : ''} onChange={(event) => choose(role, event.target.value)}>
                                    <option value="">{t.automatic(ttsManager.automaticVoice(language, role)?.name ?? '')}</option>
                                    {voices[role].map(({ name, lang }) => <option key={`${name} ${lang}`} value={name}>{name}</option>)}
                                </select>
                            </label>
                            <Button look="secondary" onClick={() => listen(role)} aria-label={`${t.preview}: ${t.roles[role]}`}>
                                <Volume2 size={18} aria-hidden="true" /> {t.preview}
                            </Button>
                        </div>
                    );
                })}
            </section>
        </DataWindow>
    );
}
