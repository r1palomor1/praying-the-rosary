import type { Language, PrayerVoice, ReadingVoice } from '../../types';
import type { SpeakerRole } from '../../utils/phoneVoices';

export const voiceText = {
    en: {
        title: 'Voices', rosary: 'Voices of the Rosary',
        voices: {
            recorded: { name: 'Recorded voices', about: 'Two calm voices. They also go on when the screen is locked.' },
            phone: { name: 'Voices of this device', about: 'They stop when the screen is locked.' },
        } satisfies Record<PrayerVoice, object>,
        reading: 'Voice for the Bible, readings and answers',
        readers: {
            female: { name: 'Kristin', about: 'A woman’s voice. It also goes on when the screen is locked.' },
            male: { name: 'John', about: 'A man’s voice. It also goes on when the screen is locked.' },
            phone: { name: 'Voice of this device', about: 'It stops when the screen is locked.' },
        } satisfies Record<ReadingVoice, object>,
        download: (size: string) => `Download ${size}`, stop: 'Stop', remove: 'Remove', confirm: 'Tap again to remove', again: 'Try again',
        states: {
            unknown: 'Looking…', complete: 'On this device. It also works without internet.', unavailable: 'Not possible now. Check your internet connection.',
            incomplete: 'It has to be downloaded once. Until then, the voice of this device reads.',
            failed: 'It did not finish. Check your internet connection and your free space, then try again.',
        },
        downloading: (percent: number) => `${percent}% is on this device. You can close this window.`,
        mobile: 'You are using mobile data now.', noSample: 'The sample cannot be played now. Check your internet connection.',
        device: 'Voices of this device', about: 'For devotions, and wherever no other voice was chosen or a recording is missing.',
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
        reading: 'Voz para la Biblia, las lecturas y las respuestas',
        readers: {
            female: { name: 'Claude', about: 'Voz de mujer, de México. También sigue con la pantalla bloqueada.' },
            male: { name: 'Davefx', about: 'Voz de hombre, de España. También sigue con la pantalla bloqueada.' },
            phone: { name: 'Voz de este dispositivo', about: 'Se detiene al bloquear la pantalla.' },
        } satisfies Record<ReadingVoice, object>,
        download: (size: string) => `Descargar ${size}`, stop: 'Detener', remove: 'Eliminar', confirm: 'Toca otra vez para eliminar', again: 'Intentar otra vez',
        states: {
            unknown: 'Buscando…', complete: 'En este dispositivo. También funciona sin internet.', unavailable: 'No es posible ahora. Revisa tu conexión a internet.',
            incomplete: 'Hay que descargarla una vez. Hasta entonces lee la voz de este dispositivo.',
            failed: 'No terminó. Revisa tu conexión a internet y el espacio libre, e inténtalo otra vez.',
        },
        downloading: (percent: number) => `${percent} % está en este dispositivo. Puedes cerrar esta ventana.`,
        mobile: 'Ahora usas datos móviles.', noSample: 'La muestra no se puede escuchar ahora. Revisa tu conexión a internet.',
        device: 'Voces de este dispositivo', about: 'Para las devociones, y donde no se eligió otra voz o falta una grabación.',
        roles: { leader: 'Quien guía', response: 'Quien responde' } satisfies Record<SpeakerRole, string>,
        automatic: (name: string) => `Automática (${name})`, preview: 'Escuchar',
        none: 'Este dispositivo no tiene voces en español.',
    },
};

export const voiceName = (voice: PrayerVoice, language: Language) => voiceText[language].voices[voice].name;
