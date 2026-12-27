import type { Language, MeditationSilence } from '../../types';

export function silenceName(seconds: MeditationSilence, language: Language): string {
    if (seconds === 0) return language === 'es' ? 'Sin silencio' : 'Off';
    return language === 'es' ? `${seconds} segundos` : `${seconds} seconds`;
}
