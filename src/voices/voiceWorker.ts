/** Turns a text into sound, on the device. It runs apart from the page, so that the page never stands still. */
import { openStore } from '../services/keptFiles';
import type { EnglishWords } from './english';
import { createEnglishWords } from './englishWords';
import { signsOf, soundsOf } from './sounds';
import { addressOf, loadVoiceList, VOICE_CACHE, type Voice, type VoiceId } from './voiceList';

/** `silence`: so many seconds of it follow. An empty text only starts the voice. */
export interface VoiceQuestion {
    voice: VoiceId;
    text: string;
    silence: number;
}
export type VoiceAnswer = { sound: ArrayBuffer; seconds: number } | { error: string };

/** The few parts of onnxruntime-web that are used. It is not in the app itself, because it has 15 MB. */
interface Ort {
    env: { wasm: { numThreads: number; wasmPaths: { mjs: string }; wasmBinary: ArrayBuffer } };
    Tensor: new (type: string, data: BigInt64Array | Float32Array, size: number[]) => unknown;
    InferenceSession: { create: (model: Uint8Array, options: { executionProviders: string[] }) => Promise<{ run: (input: Record<string, unknown>) => Promise<Record<string, { data: Float32Array }>> }> };
}

/** Only from the device. Nothing this large may be loaded without being asked for. */
async function kept({ file, bytes }: { file: string; bytes: number }): Promise<Blob> {
    const cache = await openStore(VOICE_CACHE);
    const blob = await (await cache?.match(addressOf(file)))?.blob();
    if (!blob) throw new Error(`${file} is not on this device`);
    if (blob.size !== bytes) {
        await cache?.delete(addressOf(file));
        throw new Error(`${file} is damaged`);
    }
    return blob;
}

async function start(id: VoiceId): Promise<(text: string, silence: number) => Promise<{ sound: ArrayBuffer; seconds: number }>> {
    const { voices, shared } = await loadVoiceList();
    const voice = voices[id];
    const [[runtime, engine, wasm], [wordFile], parts] = await Promise.all([Promise.all(shared.all.map(kept)), Promise.all(shared[voice.language].map(kept)), Promise.all(voice.files.filter(({ file }) => file.endsWith('.bin')).map(kept))]);
    const words: EnglishWords | null = wordFile ? createEnglishWords(JSON.parse(await wordFile.text())) : null;

    const script = (blob: Blob) => URL.createObjectURL(new Blob([blob], { type: 'text/javascript' }));
    const ort = await import(/* @vite-ignore */ script(runtime)) as Ort;
    // More than one core needs an app that is cut off from other pages. One is several times faster than speech
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { mjs: script(engine) };
    ort.env.wasm.wasmBinary = await wasm.arrayBuffer();
    const session = await ort.InferenceSession.create(new Uint8Array(await new Blob(parts).arrayBuffer()), { executionProviders: ['wasm'] });
    const whole = (numbers: number[]) => new ort.Tensor('int64', BigInt64Array.from(numbers, BigInt), [1, numbers.length]);

    return async (text, silence) => {
        const signs = signsOf(soundsOf(text, voice.language, words, voice), voice);
        const out = await session.run({
            input: whole(signs),
            input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(signs.length)), [1]),
            scales: new ort.Tensor('float32', Float32Array.from(voice.scales), [3]),
        });
        return wav(Object.values(out)[0].data, voice, silence);
    };
}

/** Loud moments become a little softer, so that they are not cut off. */
const soften = (sample: number) => (Math.abs(sample) <= 0.8 ? sample : Math.sign(sample) * (0.8 + 0.2 * Math.tanh((Math.abs(sample) - 0.8) / 0.2)));

/** Softer than this is not heard. */
const QUIET = 0.01;

/** Some voices are silent for half a second before and after each sentence. The pauses are the same for all of them. */
function withoutSilence(samples: Float32Array, { rate, gain }: Voice): Float32Array {
    const isHeard = (sample: number) => Math.abs(sample * gain) > QUIET;
    const first = samples.findIndex(isHeard);
    // Also when it is not a number
    if (first < 0) throw new Error('Nothing would be heard');
    const edge = Math.round(rate * 0.04);
    let last = samples.length - 1;
    while (!isHeard(samples[last])) last--;
    return samples.subarray(Math.max(0, first - edge), last + edge);
}

/** A sound file with 16 bits a sample. */
function wav(made: Float32Array, voice: Voice, silence: number): { sound: ArrayBuffer; seconds: number } {
    const { rate, gain } = voice;
    const samples = withoutSilence(made, voice);
    const length = samples.length + Math.round(silence * rate);
    const file = new DataView(new ArrayBuffer(44 + length * 2));
    const write = (at: number, text: string) => [...text].forEach((letter, index) => file.setUint8(at + index, letter.charCodeAt(0)));
    write(0, 'RIFF');
    file.setUint32(4, 36 + length * 2, true);
    write(8, 'WAVEfmt ');
    file.setUint32(16, 16, true);
    file.setUint16(20, 1, true); // PCM
    file.setUint16(22, 1, true); // mono
    file.setUint32(24, rate, true);
    file.setUint32(28, rate * 2, true);
    file.setUint16(32, 2, true);
    file.setUint16(34, 16, true);
    write(36, 'data');
    file.setUint32(40, length * 2, true);
    samples.forEach((sample, index) => file.setInt16(44 + index * 2, Math.round(soften(sample * gain) * 32767), true));
    return { sound: file.buffer, seconds: length / rate };
}

let started: { id: VoiceId; say: ReturnType<typeof start> } | null = null;

self.onmessage = async ({ data: { voice, text, silence } }: MessageEvent<VoiceQuestion>) => {
    const answer = (reply: VoiceAnswer) => self.postMessage(reply, { transfer: 'sound' in reply ? [reply.sound] : [] });
    try {
        if (started?.id !== voice) started = { id: voice, say: start(voice) };
        const say = await started.say;
        answer(text ? await say(text, silence) : { sound: new ArrayBuffer(0), seconds: 0 });
    } catch (error) {
        started = null;
        answer({ error: String(error) });
    }
};
