/**
 * An in-memory stand-in for `localStorage`.
 *
 * It behaves like the real one where the app depends on it: `Object.keys()`
 * lists the stored keys, and a full store throws `QuotaExceededError`.
 */
export interface MemoryStorage extends Storage {
    /** Largest total size in characters before writes throw. */
    quota: number;
}

export function createMemoryStorage(initial: Record<string, string> = {}): MemoryStorage {
    const entries = new Map<string, string>(Object.entries(initial));
    let quota = Number.POSITIVE_INFINITY;

    const sizeWith = (key: string, value: string) => {
        let size = key.length + value.length;
        for (const [k, v] of entries) if (k !== key) size += k.length + v.length;
        return size;
    };

    const api = {
        get length() {
            return entries.size;
        },
        get quota() {
            return quota;
        },
        set quota(value: number) {
            quota = value;
        },
        key: (index: number) => [...entries.keys()][index] ?? null,
        getItem: (key: string) => entries.get(String(key)) ?? null,
        setItem: (key: string, value: string) => {
            if (sizeWith(String(key), String(value)) > quota) {
                throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
            }
            entries.set(String(key), String(value));
        },
        removeItem: (key: string) => {
            entries.delete(String(key));
        },
        clear: () => entries.clear(),
    };

    return new Proxy(api as unknown as MemoryStorage, {
        ownKeys: () => [...entries.keys()],
        getOwnPropertyDescriptor: (_target, key) =>
            typeof key === 'string' && entries.has(key)
                ? { value: entries.get(key), enumerable: true, configurable: true, writable: true }
                : undefined,
    });
}
