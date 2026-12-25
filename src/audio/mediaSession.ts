/** What the lock screen, a watch or a car shows about the prayer, and its buttons there. */
export interface LockScreen {
    title: string;
    artist: string;
    album: string;
    /** The address of a picture. */
    picture?: string;
    isPlaying: boolean;
}

export interface LockScreenButtons {
    play: () => void;
    pause: () => void;
    previoustrack: () => void;
    nexttrack: () => void;
}

const forEachButton = (buttons: LockScreenButtons | null) => {
    for (const action of ['play', 'pause', 'previoustrack', 'nexttrack'] as const) {
        try {
            navigator.mediaSession.setActionHandler(action, buttons && buttons[action]);
        } catch {
            // This browser does not know the button
        }
    }
};

export function showOnLockScreen({ title, artist, album, picture, isPlaying }: LockScreen): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
        title, artist, album,
        artwork: [picture ? { src: picture, type: 'image/webp' } : { src: '/pwa-512x512.png', type: 'image/png', sizes: '512x512' }],
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
}

/** Returns how to give the buttons back. */
export function connectLockScreen(buttons: LockScreenButtons): () => void {
    if (!('mediaSession' in navigator)) return () => {};
    forEachButton(buttons);
    return () => {
        forEachButton(null);
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
    };
}
