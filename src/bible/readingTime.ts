/** Words a minute at the ordinary speed of the voice, which is about how fast people read the Bible aloud. */
const WORDS_A_MINUTE = 150;
/** The ordinary speed in the settings. */
const ORDINARY_SPEED = 0.85;

export const countWords = (text: string): number => text.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)?.length ?? 0;

/** Whole minutes, and at least one while there is something to read. */
export const minutesFor = (words: number, speed: number): number =>
    (words === 0 ? 0 : Math.max(1, Math.round(words / (WORDS_A_MINUTE * (speed / ORDINARY_SPEED)))));
