import type { Language, PrayerVoice } from '../../types';
import type { SpeakerRole } from '../../utils/phoneVoices';

export const voiceText = {
    en: {
        title: 'Voices', rosary: 'Voices of the Rosary',
        voices: {
            recorded: { name: 'Recorded voices', about: 'Two calm voices. They also go on when the screen is locked.' },
            phone: { name: 'Voices of this device', about: 'They stop when the screen is locked.' },
        } satisfies Record<PrayerVoice, object>,
        device: 'Voices of this device', about: 'For readings, devotions and answers, and for any prayer whose recording is missing.',
        roles: { leader: 'Leader', response: 'Response' } satisfies Record<SpeakerRole, string>,
        automatic: (name: string) => `Automatic (${name})`, preview: 'Listen',
        none: 'This device has no voices for English.',
    },
    es: {
        title: 'Voces', rosary: 'Voces del Rosario',
        voices: {
            recorded: { name: 'Voces grabadas', about: 'Dos voces serenas. También siguen con la pantalla bloqueada.' },
            phone: { name: 'Voces de este dispositivo', about: 'Se detienen al bloquear la pantalla.' },
        } satisfies Record<PrayerVoice, object>,
        device: 'Voces de este dispositivo', about: 'Para lecturas, devociones y respuestas, y para una oración cuya grabación falte.',
        roles: { leader: 'Quien guía', response: 'Quien responde' } satisfies Record<SpeakerRole, string>,
        automatic: (name: string) => `Automática (${name})`, preview: 'Escuchar',
        none: 'Este dispositivo no tiene voces en español.',
    },
};

export const voiceName = (voice: PrayerVoice, language: Language) => voiceText[language].voices[voice].name;
