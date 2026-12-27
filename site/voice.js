/** Turns text into speech on this device. Runs apart from the page, so that the page never freezes. */
import { phonemize } from './phonemizer.js';
import { spanish } from './spanish.js';

const HERE = ['localhost', '127.0.0.1'].includes(self.location.hostname);
const KOKORO = HERE ? '/models/kokoro/' : 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
const PIPER = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
const kokoroFile = (name) => KOKORO + (HERE ? name : name.endsWith('.onnx') ? `onnx/${name}` : name.endsWith('.bin') ? `voices/${name}` : name);
const piperFile = { en: HERE ? '/models/piper/en.onnx' : `${PIPER}en/en_US/kristin/medium/en_US-kristin-medium.onnx`, es: HERE ? '/models/piper/es.onnx' : `${PIPER}es/es_MX/claude/high/es_MX-claude-high.onnx` };
const STORE = 'voice-test-v1';
const send = (type, more, move = []) => self.postMessage({ type, ...more }, move);

/** From this device if it is here already, otherwise from the internet, with progress. */
async function file(url, onProgress) {
    const store = await caches.open(STORE).catch(() => null);
    const kept = await store?.match(url);
    if (kept) return new Uint8Array(await kept.arrayBuffer());
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`Download failed: ${reply.status}`);
    const total = Number(reply.headers.get('content-length')) || 0;
    const parts = []; let got = 0;
    for (const reader = reply.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); got += value.length; onProgress?.(got, total);
    }
    const bytes = new Uint8Array(got); let at = 0;
    for (const part of parts) { bytes.set(part, at); at += part.length; }
    await store?.put(url, new Response(bytes)).catch(() => {});
    return bytes;
}

// What is written between two marks is turned into sounds; the marks stay, because the voice pauses at them
const MARKS = /(\s*[;:,.!?¡¿—…"«»“”()]+\s*)/;
async function sounds(text, language) {
    const pieces = await Promise.all(text.split(MARKS).map(async (piece, i) => (i % 2 || !piece.trim() ? piece : language === 'es' ? spanish(piece) : (await phonemize(piece, language)).join(' ').trim())));
    return pieces.join('').trim();
}
const replaceAll = (text, pairs) => pairs.reduce((now, [from, to]) => now.replaceAll(from, to), text);
const PAIRS = {
    en: [['aɪ', 'I'], ['aʊ', 'W'], ['dʒ', 'ʤ'], ['eɪ', 'A'], ['tʃ', 'ʧ'], ['ɔɪ', 'Y'], ['oʊ', 'O'], ['əʊ', 'Q'], ['əl', 'ᵊl'], ['ɚ', 'əɹ'], ['ɜːɹ', 'ɜɹ'], ['ɜː', 'ɜɹ'], ['ɪə', 'iə'], ['ː', ''], ['r', 'ɹ'], ['ɐ', 'ə'], ['ɬ', 'l'], ['o', 'ɔ'], ['ɾ', 'T'], ['ʔ', 't'], ['e', 'A']],
    es: [['aɪ', 'I'], ['aʊ', 'W'], ['dʒ', 'ʤ'], ['eɪ', 'A'], ['oʊ', 'O'], ['tʃ', 'ʧ'], ['ɔɪ', 'Y'], ['-', '']],
};
const long = (numbers) => new ort.Tensor('int64', BigInt64Array.from(numbers, BigInt), [1, numbers.length]);
let ort, engine;

const ENGINES = {
    async kokoro({ language, chip, onProgress }) {
        const [model, voice, words] = await Promise.all([
            file(kokoroFile('model_quantized.onnx'), onProgress),
            file(kokoroFile(language === 'es' ? 'ef_dora.bin' : 'af_heart.bin')), file(kokoroFile('tokenizer.json')),
        ]);
        const styles = new Float32Array(voice.buffer); const ids = JSON.parse(new TextDecoder().decode(words)).model.vocab;
        const session = await ort.InferenceSession.create(model, { executionProviders: chip ? ['webgpu', 'wasm'] : ['wasm'] });
        const speed = language === 'es' ? 0.81 : 0.9; // As in the recordings of the Rosary
        return async (text) => {
            const said = replaceAll(await sounds(text, language === 'es' ? 'es' : 'en-us'), PAIRS[language]);
            const tokens = [...said].map((letter) => ids[letter]).filter((id) => id !== undefined).slice(0, 510);
            const at = Math.min(tokens.length - 1, 509) * 256;
            const out = await session.run({ input_ids: long([0, ...tokens, 0]), style: new ort.Tensor('float32', styles.slice(at, at + 256), [1, 256]), speed: new ort.Tensor('float32', [speed], [1]) });
            return { samples: Object.values(out)[0].data, rate: 24000, said };
        };
    },
    async piper({ language, onProgress }) {
        const [model, about] = await Promise.all([file(piperFile[language], onProgress), file(`${piperFile[language]}.json`)]);
        const { phoneme_id_map: ids, espeak, inference, audio } = JSON.parse(new TextDecoder().decode(about));
        const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
        const slower = inference.length_scale / (language === 'es' ? 0.85 : 0.9);
        return async (text) => {
            const said = (await sounds(text, language === 'es' ? 'es' : espeak.voice)).normalize('NFD');
            const tokens = [ids['^'][0], ids['_'][0]];
            for (const letter of said) if (ids[letter]) tokens.push(...ids[letter], ids['_'][0]);
            tokens.push(ids['$'][0]);
            const out = await session.run({ input: long(tokens), input_lengths: new ort.Tensor('int64', [BigInt(tokens.length)], [1]), scales: new ort.Tensor('float32', [inference.noise_scale, slower, inference.noise_w], [3]) });
            return { samples: Object.values(out)[0].data, rate: audio.sample_rate, said };
        };
    },
};

self.onmessage = async ({ data }) => {
    try {
        if (data.do === 'load') {
            const chip = data.method === 'chip';
            ort = await import(chip ? './ort/ort.webgpu.min.mjs' : './ort/ort.wasm.min.mjs');
            ort.env.wasm.wasmPaths = new URL('./ort/', self.location.href).href;
            ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(data.threads ?? 4, navigator.hardwareConcurrency || 1) : 1;
            let downloaded = 0; const started = performance.now();
            engine = await ENGINES[data.engine]({ language: data.language, chip, onProgress: (got, total) => { downloaded = performance.now(); send('progress', { got, total }); } });
            send('ready', { downloadMs: downloaded ? downloaded - started : 0, startMs: performance.now() - (downloaded || started), threads: ort.env.wasm.numThreads });
        } else if (data.do === 'say') {
            for (const [i, text] of data.sentences.entries()) {
                const started = performance.now(); const { samples, rate, said } = await engine(text);
                const own = Float32Array.from(samples);
                // Some graphics chips calculate too roughly, and then there is nothing to hear
                if (!own.length || own.some((x) => !Number.isFinite(x)) || !own.some((x) => Math.abs(x) > 0.01)) throw new Error('no usable sound');
                send('sound', { i, rate, said, samples: own, ms: performance.now() - started, seconds: own.length / rate }, [own.buffer]);
            }
            send('end');
        }
    } catch (error) { send('error', { message: String(error?.message ?? error).slice(0, 300) }); }
};
