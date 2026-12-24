/** Finds the Rosary left unfinished on an earlier day, so it can be offered again. */
import type { Language, MysterySetType } from '../types';
import { addDays, localISODate } from './dates';
import { getTodaysMystery } from './mysterySelector';
import { PrayerFlowEngine } from './prayerFlowEngine';
import {
    hideArchivedProgress, hideProgress, isFromToday, loadPrayerProgress, loadProgressArchive, progressTime, putAwayProgress, savePrayerProgress,
    type PrayerProgress,
} from './storage';

const MYSTERIES: readonly MysterySetType[] = ['joyful', 'sorrowful', 'glorious', 'luminous'];
const OFFER_FOR_MS = 36 * 60 * 60 * 1000;
/** Prayed after this hour, it was "last night". */
const EVENING_HOUR = 17;

export interface UnfinishedRosary {
    mysteryType: MysterySetType;
    currentStepIndex: number;
    /** The moment it was left on the earlier day. */
    leftAt: number;
    /** Left yesterday evening. Unknown for progress without a time, so then it is false. */
    lastNight: boolean;
}

export type RosaryPart = 'opening' | 'closing' | 1 | 2 | 3 | 4 | 5;

const lastStep = (mysteryType: MysterySetType) => new PrayerFlowEngine(mysteryType, 'en').getTotalSteps() - 1;

const isUnfinished = (entry: PrayerProgress, mysteryType: MysterySetType) =>
    entry.currentStepIndex > 0 && entry.currentStepIndex < lastStep(mysteryType);

/** When a prayer from an earlier day was left, or `undefined` for one that was begun today. */
const leftOnEarlierDay = (entry: PrayerProgress) => (isFromToday(entry) ? entry.carriedFrom : progressTime(entry));

const wasLastNight = (leftAt: number) => {
    const left = new Date(leftAt);
    return left.getHours() >= EVENING_HOUR && localISODate(left) === addDays(localISODate(), -1);
};

/** The latest Rosary left unfinished on an earlier day, from the last 36 hours. */
export function findUnfinishedRosary(): UnfinishedRosary | null {
    const now = Date.now();
    const archive = loadProgressArchive();
    const found: UnfinishedRosary[] = [];

    for (const mysteryType of MYSTERIES) {
        const live = loadPrayerProgress(mysteryType);
        const archived = archive[mysteryType];
        const entries = [live];
        // Prayed as far or further since then: the archived place is out of date.
        const isOutdated = live && live.currentStepIndex >= archived?.currentStepIndex && progressTime(live) >= progressTime(archived);
        if (archived && !isOutdated) entries.push(archived);

        for (const entry of entries) {
            if (!entry || entry.hidden || !isUnfinished(entry, mysteryType)) continue;
            const leftAt = leftOnEarlierDay(entry);
            if (leftAt === undefined || !(leftAt <= now && now - leftAt <= OFFER_FOR_MS)) continue;
            found.push({
                mysteryType,
                currentStepIndex: entry.currentStepIndex,
                leftAt,
                lastNight: entry.savedAt !== undefined && wasLastNight(leftAt),
            });
        }
    }
    return found.sort((a, b) => b.leftAt - a.leftAt)[0] ?? null;
}

export function partOfRosary({ mysteryType, currentStepIndex }: UnfinishedRosary): RosaryPart {
    const engine = new PrayerFlowEngine(mysteryType, 'en');
    engine.jumpToStep(currentStepIndex);
    const decade = engine.getCurrentStep().decadeNumber;
    if (decade) return decade as RosaryPart;
    return currentStepIndex < engine.getTotalSteps() / 2 ? 'opening' : 'closing';
}

/** Makes it today's progress, at the same step. Finishing it then counts for today. */
export function continueUnfinishedRosary({ mysteryType, currentStepIndex, leftAt }: UnfinishedRosary, language: Language): void {
    savePrayerProgress({ mysteryType, currentStepIndex, language, carriedFrom: leftAt });
}

/** Stops offering it. It stays in the archive. */
export function declineUnfinishedRosary({ mysteryType }: UnfinishedRosary): void {
    const live = loadPrayerProgress(mysteryType);
    if (live && leftOnEarlierDay(live) !== undefined) {
        // Already continued today: it stays in progress on the Mysteries tab, unless today's own Rosary needs its place.
        if (isFromToday(live) && mysteryType !== getTodaysMystery()) hideProgress(mysteryType);
        else putAwayProgress(mysteryType);
    }
    hideArchivedProgress(mysteryType);
}

/** Whether today's progress of this mystery belongs to a Rosary begun on an earlier day. */
export function isCarriedOver(mysteryType: MysterySetType): boolean {
    const live = loadPrayerProgress(mysteryType);
    return live !== null && isFromToday(live) && live.carriedFrom !== undefined;
}

/**
 * After a Rosary is finished, puts away the other mysteries: what is unfinished
 * today stays in progress, everything else goes to the archive.
 */
export function putAwayOtherMysteries(finished: MysterySetType): void {
    for (const mysteryType of MYSTERIES) {
        const live = mysteryType === finished ? null : loadPrayerProgress(mysteryType);
        if (!live || (isFromToday(live) && isUnfinished(live, mysteryType))) continue;
        putAwayProgress(mysteryType);
    }
}
