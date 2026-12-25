/**
 * The Rosary has one player for the prayer screen and quick play since Phase 2.1.
 * The one before it can be switched on again in the debug menu, until Phase 7.3.
 */
const KEY = 'prayer_engine_v2';

function read(): boolean {
    try {
        return localStorage.getItem(KEY) !== 'false';
    } catch {
        return true;
    }
}

/** Decided when the app starts. */
export const isSharedPlayer = read();

/** Takes effect when the app is loaded again. */
export function switchPlayer(shared: boolean): void {
    localStorage.setItem(KEY, String(shared));
}
