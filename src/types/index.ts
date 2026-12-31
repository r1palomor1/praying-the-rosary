// Language types
export type Language = 'en' | 'es';

// Mystery set types
export type MysterySetType = 'joyful' | 'sorrowful' | 'glorious' | 'luminous';

// Day of week mapping
export type DayOfWeek = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

// Individual mystery
export interface Mystery {
    number: 1 | 2 | 3 | 4 | 5;
    title: {
        en: string;
        es: string;
    };
    scripture: {
        en: {
            reference: string;
            text: string;
        };
        es: {
            reference: string;
            text: string;
        };
    };
    reflection: {
        en: string;
        es: string;
    };
    fruit?: {
        en: string;
        es: string;
    };
    imageUrl: {
        sm: string;   // 640px - Mobile
        md: string;   // 1024px - Tablet
        lg: string;   // 1920px - Desktop
    };
}

// Mystery set (collection of 5 mysteries)
export interface MysterySet {
    type: MysterySetType;
    name: {
        en: string;
        es: string;
    };
    days: DayOfWeek[];
    mysteries: Mystery[];
    gradientImage?: string; // Optional gradient background for mystery card
}

// Prayer text
export interface Prayer {
    name: {
        en: string;
        es: string;
    };
    text: {
        en: string;
        es: string;
    };
}

// Prayer sequence for a decade
export interface PrayerSequence {
    ourFather: Prayer;
    hailMary: Prayer;
    gloryBe: Prayer;
    oMyJesus: Prayer;
}

// Closing prayers
export interface ClosingPrayers {
    hailHolyQueen: Prayer;
    litany: Prayer;
    finalPrayer: Prayer;
    signOfTheCross: Prayer;
}

// User session state
export interface UserSession {
    date: string; // ISO date string
    mysterySetType: MysterySetType;
    currentMysteryNumber: 1 | 2 | 3 | 4 | 5;
    currentBeadNumber: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10; // 0 = Our Father, 1-10 = Hail Marys
    completed: boolean;
    language: Language;
}

/** How much of a mystery is shown and said: title and fruit; with the Scripture; with the Scripture and the meditation. */
export type Announcement = 'short' | 'standard' | 'full';

/** The Rosary is said by the recorded voices or by those of the phone. */
export type PrayerVoice = 'recorded' | 'phone';

/** Seconds of silence after a mystery was announced. */
export type MeditationSilence = 0 | 15 | 30 | 60;

/** The voices of the phone that someone chose, by name. A phone that does not have one uses its own best voice. */
export type VoiceNames = Partial<Record<Language, Partial<Record<'leader' | 'response', string>>>>;

/** Who reads the Bible, the readings and the answers aloud: a voice of the app, or that of the phone. */
export type ReadingVoice = 'female' | 'male' | 'phone';
/** Without a choice it is the phone. A voice that is not on the device is read by the phone too. */
export type ReadingVoices = Partial<Record<Language, ReadingVoice>>;

// App settings
export interface AppSettings {
    language: Language;
    theme: 'light' | 'dark';
    audioEnabled: boolean;
    volume: number; // 0-1
    speechRate?: number; // 0.5-2.0, default 0.85
    fontSize?: 'normal' | 'large' | 'xl';
    femaleVoiceName?: string; // Name of preferred female voice
    maleVoiceName?: string; // Name of preferred male voice
    mysteryLayout?: 'classic' | 'cinematic'; // Visual style for mystery pages
    announcement?: Announcement; // Since Phase 2.2
    prayerVoice?: PrayerVoice; // Since Phase 2.2
    voiceNames?: VoiceNames; // Since Phase 2.2
    readingVoices?: ReadingVoices; // Since Phase 4.6
    keepScreenOn?: boolean; // Since Phase 2.2, default true
    beadVibration?: boolean; // Since Phase 2.3, default false
    meditationSilence?: MeditationSilence; // Since Phase 2.3, default 0
    readIntentions?: boolean; // Since Phase 2.3, default false
    bibleStartDate?: string; // ISO date string for Bible in a Year start
    bibleCompletedDays?: number[]; // Array of completed day numbers (1-365)
}

// Prayer stage (what prayer is currently being displayed)
export type PrayerStage =
    | 'opening-sign-of-cross'
    | 'apostles-creed'
    | 'our-father'
    | 'hail-mary'
    | 'glory-be'
    | 'o-my-jesus'
    | 'mystery-intro'
    | 'closing-prayers'
    | 'complete';

// Current prayer state
export interface PrayerState {
    stage: PrayerStage;
    mysteryNumber: number;
    beadNumber: number;
    isPlaying: boolean;
}
