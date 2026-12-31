import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { playSample } from '../../audio/voiceSample';
import { useApp } from '../../context/AppContext';
import { usesMobileData } from '../../services/keptFiles';
import type { Language, ReadingVoice } from '../../types';
import { offlineVoices } from '../../voices/offlineVoices';
import { VOICE_OF, type VoiceId } from '../../voices/voiceList';
import { Button } from '../ui/Button';
import { voiceText } from './voiceText';

/** Who reads the Bible, the readings and the answers aloud, in the language of the app. */
export function ReadingVoiceSettings({ language }: { language: Language }) {
    const t = voiceText[language];
    const { readingVoices, setReadingVoices } = useApp();
    const chosen = readingVoices[language] ?? 'phone';
    const choose = (voice: ReadingVoice) => setReadingVoices({ ...readingVoices, [language]: voice });

    return (
        <section className="audio-window-part">
            <fieldset className="import-choice">
                <legend>{t.reading}</legend>
                {(['female', 'male', 'phone'] as const).map((voice) => (
                    <label key={voice} className={`import-card ${chosen === voice ? 'active' : ''}`}>
                        <input type="radio" name="reading-voice" checked={chosen === voice} onChange={() => choose(voice)} />
                        <span><strong>{t.readers[voice].name}</strong>{t.readers[voice].about}</span>
                    </label>
                ))}
            </fieldset>
            {/* The choice again, so that a voice that failed before is tried again after a download */}
            {chosen !== 'phone' && <AppVoice key={VOICE_OF[language][chosen]} id={VOICE_OF[language][chosen]} name={t.readers[chosen].name} language={language} onDownload={() => choose(chosen)} />}
        </section>
    );
}

/** Listen to it, and put it on the device. */
function AppVoice({ id, name, language, onDownload }: { id: VoiceId; name: string; language: Language; onDownload: () => void }) {
    const t = voiceText[language];
    const { status, kept, total } = offlineVoices.useStates()[id];
    const { speechRate } = useApp();
    const [asksToRemove, setAsksToRemove] = useState(false);
    const [hasNoSample, setHasNoSample] = useState(false);
    const stopSample = useRef(() => {});
    useEffect(() => {
        void offlineVoices.look(id);
        return () => stopSample.current();
    }, [id]);

    const listen = () => {
        setHasNoSample(false);
        stopSample.current();
        stopSample.current = playSample(id, speechRate, () => setHasNoSample(true));
    };
    const download = () => {
        onDownload();
        void offlineVoices.download(id);
    };
    const size = `${Math.ceil((total - kept) / 1e6)}\u00a0MB`; // Never in two lines
    const [label, onClick] = status === 'downloading' ? [t.stop, () => offlineVoices.stop(id)] as const
        : status === 'unavailable' ? [t.again, () => void offlineVoices.look(id)] as const
        : status !== 'complete' ? [t.download(size), download] as const
        : !asksToRemove ? [t.remove, () => setAsksToRemove(true)] as const
        : [t.confirm, () => {
            setAsksToRemove(false);
            void offlineVoices.remove(id);
        }] as const;
    const isMain = status !== 'downloading' && status !== 'complete';
    const offersDownload = status === 'incomplete' || status === 'failed';

    return (
        <>
            <p aria-live="polite">
                {hasNoSample ? t.noSample : status === 'downloading' ? t.downloading(total ? Math.floor((kept / total) * 100) : 0) : t.states[status]}
                {offersDownload && usesMobileData() && <> <strong>{t.mobile}</strong></>}
            </p>
            {status === 'downloading' && <progress value={kept} max={total || 1} aria-label={name} />}
            <div className="voice-actions">
                <Button look="secondary" onClick={listen} aria-label={`${t.preview}: ${name}`}>
                    <Volume2 size={18} aria-hidden="true" /> {t.preview}
                </Button>
                <Button look={isMain ? 'primary' : 'secondary'} disabled={status === 'unknown'} onClick={onClick} aria-label={`${label}: ${name}`}>{label}</Button>
            </div>
        </>
    );
}
