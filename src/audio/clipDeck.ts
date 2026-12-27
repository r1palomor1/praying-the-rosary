/**
 * Plays recordings one after the other without a gap: while one audio element
 * plays, the other one loads what comes next. Use it through audioOwner.ts, so
 * that only one part of the app is heard at a time.
 *
 * It does not use the Web Audio API, which phones stop when the screen is locked.
 */
export interface Clip {
    /** What an audio element can play. */
    address: string;
    seconds: number;
    /** 1 is as it was recorded. */
    speed: number;
    /** How many seconds later than expected it may end. Without it there is time enough for a slow phone. */
    patience?: number;
}

export interface ClipEvents {
    onEnd: () => void;
    /** It cannot be played. */
    onFailed: () => void;
    /** The phone stopped it: a call, another app, or headphones that were taken off. */
    onInterrupted: () => void;
}

const silences = new Map<number, string>();

/** So many seconds in which nothing is heard, as a WAV file: 8000 samples a second of 8 bits. */
export function silenceOf(seconds: number): string {
    const made = silences.get(seconds) ?? makeSilence(seconds * 8000);
    silences.set(seconds, made);
    return made;
}

function makeSilence(samples: number): string {
    const file = new DataView(new ArrayBuffer(44 + samples));
    const write = (at: number, text: string) => [...text].forEach((letter, index) => file.setUint8(at + index, letter.charCodeAt(0)));
    write(0, 'RIFF');
    file.setUint32(4, 36 + samples, true);
    write(8, 'WAVEfmt ');
    file.setUint32(16, 16, true);
    file.setUint16(20, 1, true); // PCM
    file.setUint16(22, 1, true); // mono
    file.setUint32(24, 8000, true);
    file.setUint32(28, 8000, true);
    file.setUint16(32, 1, true);
    file.setUint16(34, 8, true);
    write(36, 'data');
    file.setUint32(40, samples, true);
    new Uint8Array(file.buffer, 44).fill(128);
    return URL.createObjectURL(new Blob([file.buffer], { type: 'audio/wav' }));
}

class ClipDeck {
    private players: [HTMLAudioElement, HTMLAudioElement] | null = null;
    /**
     * Plays silence under the prayer. Between two clips nothing would play, and a locked phone
     * would then stop the app. Android also shows its controls only for sound of over five seconds.
     */
    private background: HTMLAudioElement | null = null;
    private present = 0;
    /** Changes with every clip and every stop, so that nothing from before is reported. */
    private run = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private isAwake = false;
    private onInterrupted: (() => void) | null = null;

    /** Call it in the tap itself: some phones only let an element play later when it was started by a tap. */
    wake(): void {
        if (!this.background || !this.players) {
            const silence = silenceOf(10);
            this.background = new Audio(silence);
            this.background.loop = true;
            this.background.onpause = () => this.interrupt();
            this.players = [new Audio(silence), new Audio(silence)];
            for (const player of this.players) void player.play().catch(() => {});
        }
        this.isAwake = true;
        if (this.background.paused) void this.background.play().catch(() => {});
    }

    play({ address, seconds, speed, patience = seconds / speed + 5 }: Clip, { onEnd, onFailed, onInterrupted }: ClipEvents): void {
        this.wake();
        const run = ++this.run;
        clearTimeout(this.timer);
        this.present = 1 - this.present;
        const player = this.players![this.present];
        this.load(player, address);
        player.defaultPlaybackRate = player.playbackRate = speed;
        player.preservesPitch = true;
        if (player.currentTime > 0) player.currentTime = 0;

        const over = (report: () => void) => {
            if (run !== this.run) return;
            this.run++;
            clearTimeout(this.timer);
            report();
        };
        this.onInterrupted = onInterrupted;
        player.onended = () => over(onEnd);
        player.onerror = () => over(onFailed);
        player.onpause = () => { if (!player.ended && run === this.run) this.interrupt(); };
        // It neither ends nor fails: then the prayer must not wait for ever
        this.timer = setTimeout(() => over(() => {
            player.pause();
            onFailed();
        }), (seconds / speed + patience) * 1000);
        player.play().catch((error: DOMException) => { if (error.name !== 'AbortError') over(onFailed); });
    }

    /** Loads what will be played next. */
    prepare(address: string): void {
        if (this.players) this.load(this.players[1 - this.present], address);
    }

    stop(): void {
        this.run++;
        clearTimeout(this.timer);
        this.isAwake = false;
        this.onInterrupted = null;
        this.background?.pause();
        this.players?.forEach((player) => player.pause());
    }

    /** Not only during a clip: also in the silence after it. */
    private interrupt(): void {
        const report = this.onInterrupted;
        if (!this.isAwake || !report) return;
        this.stop();
        report();
    }

    private load(player: HTMLAudioElement, address: string): void {
        if (player.src === address) return;
        player.onended = player.onerror = player.onpause = null;
        player.src = address;
        player.preload = 'auto';
        player.load();
    }
}

export const clipDeck = new ClipDeck();
