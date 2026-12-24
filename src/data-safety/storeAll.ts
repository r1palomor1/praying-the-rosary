/** Changes several stored values as one: either all of them are stored, or nothing changes. */

/** `null` means: remove the key. Throws the storage error, after putting everything back, if something does not fit. */
export function storeAll(changes: Record<string, string | null>): void {
    const keys = Object.keys(changes).filter((key) => localStorage.getItem(key) !== changes[key]);
    const before = keys.map((key) => [key, localStorage.getItem(key)] as const);

    try {
        // Removing first makes room for the rest.
        keys.filter((key) => changes[key] === null).forEach((key) => localStorage.removeItem(key));
        for (const key of keys) {
            const value = changes[key];
            if (value !== null) localStorage.setItem(key, value);
        }
    } catch (error) {
        keys.forEach((key) => localStorage.removeItem(key));
        before.forEach(([key, value]) => {
            if (value !== null) localStorage.setItem(key, value);
        });
        throw error;
    }
}

/** Everything in `localStorage`, as it is. */
export function readEverything(): Record<string, string> {
    const entries: Record<string, string> = {};
    for (const key of Object.keys(localStorage)) {
        const value = localStorage.getItem(key);
        if (value !== null) entries[key] = value;
    }
    return entries;
}
