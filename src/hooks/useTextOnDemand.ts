import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareAudioInTap } from '../audio/audioOwner';
import { subscribeToData } from '../data-safety/dataEvents';

/** `stopped`: tapped again while loading, or the screen was left. */
export type LoadResult<T> = { status: 'loaded'; text: T } | { status: 'failed' } | { status: 'stopped' };

/** Texts loaded or being loaded since the app was opened, so that a card asks for its text only once. */
const texts = new Map<string, Promise<unknown>>();

/**
 * Loads the text a quick play reads aloud: when it is tapped, or before that if
 * `loadNow` is set, but never because someone only looks at Home.
 *
 * `key` names the text. When it changes, another text is needed. `isWhole` says
 * whether a loaded text is worth keeping; one with a part missing is asked for again.
 */
export function useTextOnDemand<T>(key: string, load: () => Promise<T>, isWhole: (text: T) => boolean, loadNow: boolean) {
    const [loaded, setLoaded] = useState<{ key: string; text: T } | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const latest = useRef({ key, load, isWhole });
    useEffect(() => { latest.current = { key, load, isWhole }; });

    const request = useCallback((): { key: string; text: Promise<T> } => {
        const { key: wanted, load: start, isWhole: isComplete } = latest.current;
        const known = texts.get(wanted) as Promise<T> | undefined;
        if (known) return { key: wanted, text: known };
        const text = start();
        texts.set(wanted, text);
        text.then(
            (value) => { if (!isComplete(value)) texts.delete(wanted); },
            () => texts.delete(wanted),
        );
        return { key: wanted, text };
    }, []);

    useEffect(() => {
        if (!loadNow) return;
        let isCurrent = true;
        request().text.then((text) => { if (isCurrent) setLoaded({ key, text }); }, (error) => console.warn(`${key} could not be loaded:`, error));
        return () => { isCurrent = false; };
    }, [key, loadNow, request]);

    // Each tap has a number, so that only the latest one goes on after loading.
    const tap = useRef(0);
    const stopLoading = useCallback(() => {
        tap.current++;
        setIsLoading(false);
    }, []);
    // An import or a restore stops all audio, and also what was about to start. So does leaving the screen.
    useEffect(() => {
        const unsubscribe = subscribeToData(['audio'], stopLoading);
        return () => {
            unsubscribe();
            stopLoading();
        };
    }, [stopLoading]);

    /** Call it in the tap itself. */
    const getText = useCallback(async (): Promise<LoadResult<T>> => {
        const mine = ++tap.current;
        prepareAudioInTap();
        setIsLoading(true);
        for (;;) {
            const wanted = request();
            const text = await wanted.text.catch((error) => {
                console.error(`${wanted.key} could not be loaded:`, error);
                return null;
            });
            if (mine !== tap.current) return { status: 'stopped' };
            // The language was changed in the meantime: this is no longer the text to read.
            if (wanted.key !== latest.current.key) continue;
            setIsLoading(false);
            if (text === null) return { status: 'failed' };
            setLoaded({ key: wanted.key, text });
            return { status: 'loaded', text };
        }
    }, [request]);

    return { text: loaded?.key === key ? loaded.text : null, isLoading, getText, stopLoading };
}
