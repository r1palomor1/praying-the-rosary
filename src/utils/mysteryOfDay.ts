/** Which mysteries are traditionally prayed on which day of the week. The one place that knows it. */
import type { MysterySetType } from '../types';
import { parseLocalDate } from './dates';

/** From Sunday to Saturday, as `Date.getDay()` counts. */
const WEEK: readonly MysterySetType[] = ['glorious', 'joyful', 'sorrowful', 'glorious', 'luminous', 'sorrowful', 'joyful'];

/** `day` is `YYYY-MM-DD`. */
export const mysteryOfDay = (day: string): MysterySetType => WEEK[parseLocalDate(day).getDay()];
