/** The voices that can be put on the device, for what is read aloud outside the Rosary. scripts/voices makes them. */
import { fetchKept } from '../services/keptFiles';
import type { Language } from '../types';
import type { VoiceSigns } from './sounds';

/** A phone keeps what it has, so any other sound needs a new number: here, and for the cache. */
const FOLDER = '/voices/v1';
export const VOICE_CACHE = 'rosary-voices-v1';

interface VoiceFile {
    file: string;
    bytes: number;
    sha256: string;
}

export interface Voice extends VoiceSigns {
    language: Language;
    gender: 'female' | 'male';
    name: string;
    /** How lively it is, how slow, and how uneven. */
    scales: [number, number, number];
    /** Samples in a second. */
    rate: number;
    /** So that all voices are equally loud. */
    gain: number;
    /** How many seconds the sample for "Listen" has. */
    sample: number;
    /** Their addresses begin with the folder of the voice. The sample is one of them. */
    files: VoiceFile[];
}

export type VoiceId = 'kristin' | 'john' | 'claude' | 'davefx';

/** public/voices/v1/list.json */
export interface VoiceList {
    voices: Record<VoiceId, Voice>;
    /** What a voice needs besides itself. */
    shared: Record<'all' | Language, VoiceFile[]>;
}

export const VOICE_OF = {
    en: { female: 'kristin', male: 'john' },
    es: { female: 'claude', male: 'davefx' },
} as const satisfies Record<Language, Record<'female' | 'male', VoiceId>>;

export const addressOf = (file: string) => `${FOLDER}/${file}`;
export const sampleOf = (id: VoiceId) => addressOf(`${id}/sample.m4a`);

let known: Promise<VoiceList> | undefined;
/** Rejects when it cannot be read now, and is asked again the next time. */
export function loadVoiceList(): Promise<VoiceList> {
    known ??= fetchKept(VOICE_CACHE, addressOf('list.json')).then((response) => response.json() as Promise<VoiceList>);
    known.catch(() => { known = undefined; });
    return known;
}

export const filesOf = ({ voices, shared }: VoiceList, id: VoiceId): VoiceFile[] => [...shared.all, ...shared[voices[id].language], ...voices[id].files];
