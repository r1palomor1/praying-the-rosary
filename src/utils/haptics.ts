/** Short vibrations, to pray with closed eyes. iPhone browsers have none, and a locked phone does not vibrate for a web page. */
import type { PrayerStepType } from './prayerFlowEngine';

const SHORT = 80;

/** In milliseconds: a vibration, or a vibration, a pause and a vibration. */
const PATTERNS: Partial<Record<PrayerStepType, VibratePattern>> = {
    decade_our_father: [SHORT, 140, SHORT],
    decade_hail_mary: SHORT,
    final_hail_mary_intro: SHORT,
    // The ten Hail Marys are over
    decade_glory_be: 450,
};

export const canVibrate = (): boolean => typeof navigator.vibrate === 'function';

/** One short pulse for a Hail Mary, two for an Our Father, a long one at the end of a decade. Nothing for the other prayers. */
export function vibrateFor(prayer: PrayerStepType): void {
    const pattern = PATTERNS[prayer];
    if (pattern !== undefined && canVibrate()) navigator.vibrate(pattern);
}
