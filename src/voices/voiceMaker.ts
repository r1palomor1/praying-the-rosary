/** Asks the worker for one sound after the other, and ends it when nobody needs it any more. */
import { openStore } from '../services/keptFiles';
import { addressOf, filesOf, loadVoiceList, VOICE_CACHE, type VoiceId } from './voiceList';
import type { VoiceAnswer, VoiceQuestion } from './voiceWorker';

export interface Speech {
    address: string;
    seconds: number;
}

/** To start the voice and to make one sound. */
const PATIENCE_MS = 45_000;
/** It uses much memory, so it does not wait for ever. */
const IDLE_MS = 180_000;

/** Whether everything that this voice needs is on the device. */
export async function isOnDevice(id: VoiceId): Promise<boolean> {
    try {
        const [list, cache] = await Promise.all([loadVoiceList(), openStore(VOICE_CACHE)]);
        const kept = new Set((await cache?.keys())?.map(({ url }) => new URL(url).pathname));
        return filesOf(list, id).every(({ file }) => kept.has(addressOf(file)));
    } catch {
        return false;
    }
}

class VoiceMaker {
    private worker: Worker | null = null;
    private idle: ReturnType<typeof setTimeout> | undefined;
    /** One at a time, so that nothing old has to be made first after a stop. */
    private last: Promise<unknown> = Promise.resolve();

    /** `isWanted` is asked when its turn comes. Rejects when it is not wanted any more, or cannot be made. */
    make(question: VoiceQuestion, isWanted: () => boolean): Promise<Speech> {
        const made = this.last.then(() => {
            if (!isWanted()) throw new Error('Not needed any more');
            return this.ask(question);
        });
        this.last = made.catch(() => {});
        return made;
    }

    end(): void {
        clearTimeout(this.idle);
        this.worker?.terminate();
        this.worker = null;
    }

    private ask(question: VoiceQuestion): Promise<Speech> {
        clearTimeout(this.idle);
        this.worker ??= new Worker(new URL('./voiceWorker.ts', import.meta.url), { type: 'module' });
        const { worker } = this;
        return new Promise<Speech>((resolve, reject) => {
            const fail = (reason: string) => {
                clearTimeout(timer);
                this.end();
                reject(new Error(reason));
            };
            const timer = setTimeout(() => fail('The voice does not answer'), PATIENCE_MS);
            worker.onerror = (event) => fail(event.message || 'The voice could not be started');
            worker.onmessage = ({ data }: MessageEvent<VoiceAnswer>) => {
                if ('error' in data) {
                    fail(data.error);
                    return;
                }
                clearTimeout(timer);
                this.idle = setTimeout(() => this.end(), IDLE_MS);
                resolve({ address: URL.createObjectURL(new Blob([data.sound], { type: 'audio/wav' })), seconds: data.seconds });
            };
            worker.postMessage(question);
        });
    }
}

export const voiceMaker = new VoiceMaker();
