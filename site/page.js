import { PSALM } from './text.js';

const T = {
    en: {
        title: 'Which voice sounds best?', lead: 'All five read the same psalm. Try them from top to bottom, and say how each one sounds.',
        wifi: 'Please use Wi-Fi. Voices 3 to 5 load about 160 MB in all, only once. You can delete them below.',
        voices: { recording: ['1. The recording', 'Your Rosary voice, made on the computer. For comparison.'], phone: ['2. The voice of your phone', 'This is what the app uses now.'], cpu: ['3. Rosary voice, live, method A', 'Your phone makes it on its processor. 92 MB.'], chip: ['4. Rosary voice, live, method B', 'The same voice on the graphics chip. No new download after voice 3.'], light: ['5. A lighter voice, live', 'Another voice, smaller and faster. 63 MB.'] },
        play: 'Play', stop: 'Stop', loading: 'Loading', starting: 'Getting ready…', first: 'Making the first sentence…', playing: 'Playing', stopped: 'Stopped.',
        smooth: 'Fast enough: it plays without a break.', slow: (n) => `Too slow: it had to wait ${n} ${n === 1 ? 'time' : 'times'}.`, impossible: 'The browser on this phone cannot do this. Go on with the next one.', failed: 'It did not work. Go on with the next one.',
        ask: 'How does it sound?', rates: ['Good', 'So-so', 'Bad'], results: 'Your results', copy: 'Copy my results', copied: 'Copied. Paste it in the chat.', select: 'Please select the text above and copy it.', forget: 'Delete the downloaded voices', forgotten: 'The downloaded voices are deleted.', none: 'Nothing tried yet.',
    },
    es: {
        title: '¿Qué voz suena mejor?', lead: 'Las cinco leen el mismo salmo. Pruébalas de arriba abajo y di cómo suena cada una.',
        wifi: 'Usa wifi, por favor. Las voces 3 a 5 cargan unos 160 MB en total, una sola vez. Puedes borrarlas abajo.',
        voices: { recording: ['1. La grabación', 'La voz de tu Rosario, hecha en la computadora. Para comparar.'], phone: ['2. La voz de tu teléfono', 'Es la que usa la app ahora.'], cpu: ['3. Voz del Rosario, en vivo, método A', 'Tu teléfono la crea en su procesador. 92 MB.'], chip: ['4. Voz del Rosario, en vivo, método B', 'La misma voz en el chip gráfico. Sin otra descarga después de la voz 3.'], light: ['5. Una voz más ligera, en vivo', 'Otra voz, más pequeña y rápida. 63 MB.'] },
        play: 'Reproducir', stop: 'Detener', loading: 'Cargando', starting: 'Preparando…', first: 'Creando la primera frase…', playing: 'Reproduciendo', stopped: 'Detenida.',
        smooth: 'Bastante rápida: suena sin pausas.', slow: (n) => `Demasiado lenta: tuvo que esperar ${n} ${n === 1 ? 'vez' : 'veces'}.`, impossible: 'El navegador de este teléfono no puede hacerlo. Sigue con la siguiente.', failed: 'No funcionó. Sigue con la siguiente.',
        ask: '¿Cómo suena?', rates: ['Bien', 'Regular', 'Mal'], results: 'Tus resultados', copy: 'Copiar mis resultados', copied: 'Copiado. Pégalo en el chat.', select: 'Selecciona el texto de arriba y cópialo.', forget: 'Borrar las voces descargadas', forgotten: 'Las voces descargadas se borraron.', none: 'Todavía no probaste ninguna.',
    },
};
const ENGINE = { chip: { engine: 'kokoro', method: 'chip' }, cpu: { engine: 'kokoro', method: 'cpu' }, light: { engine: 'piper', method: 'cpu' } };
const $ = (selector, root = document) => root.querySelector(selector);
let language = new URLSearchParams(location.search).get('lang') ?? (navigator.language.startsWith('es') ? 'es' : 'en');
let running = null, device = '';
const results = {}; // `en chip`: { facts, rate }

const audio = new (window.AudioContext ?? window.webkitAudioContext)();
const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null) ?? null;
const chipWorks = adapter !== null;
const model = await navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).catch(() => null);
device = [model?.model || navigator.userAgent.match(/\(([^)]+)\)/)?.[1], `graphics ${adapter ? `${adapter.info?.vendor} ${adapter.info?.architecture}` : 'none'}`, `${navigator.hardwareConcurrency} cores`, self.crossOriginIsolated ? 'threads' : 'no threads', navigator.userAgent.match(/(Chrome|Version|Firefox|SamsungBrowser)\/\d+/g)?.join(' ')].filter(Boolean).join(', ');

function stop(message) {
    running?.end(); running = null;
    document.querySelectorAll('[data-play]').forEach((button) => { button.textContent = T[language].play; button.classList.add('main'); });
    if (message !== undefined) document.querySelectorAll('progress').forEach((bar) => bar.remove());
}
const card = (voice) => $(`[data-voice=${voice}]`);
const say = (voice, text) => { $('.status', card(voice)).textContent = text; };
function finish(voice, facts, text) { results[`${language} ${voice}`] = { ...results[`${language} ${voice}`], facts }; say(voice, text); if (running?.voice === voice) stop(''); showResults(); }

const PLAYERS = {
    recording(voice) {
        const sound = new Audio(`./recording-${language}.m4a`);
        sound.onended = () => finish(voice, 'played', '');
        sound.onerror = () => finish(voice, 'failed', T[language].failed);
        sound.play().then(() => say(voice, T[language].playing)).catch(() => {});
        return () => { sound.onended = null; sound.pause(); };
    },
    phone(voice) {
        const synth = window.speechSynthesis; if (!synth) { finish(voice, 'not there', T[language].impossible); return () => {}; }
        synth.cancel(); let name = '';
        PSALM[language].forEach((text, i, all) => {
            const u = new SpeechSynthesisUtterance(text); u.lang = language === 'es' ? 'es-MX' : 'en-US'; u.rate = 0.9;
            const own = synth.getVoices().filter((v) => v.lang.replace('_', '-').startsWith(language)); u.voice = own.find((v) => v.lang.replace('_', '-') === u.lang) ?? own[0] ?? null; name = u.voice?.name ?? 'default';
            if (i === all.length - 1) u.onend = () => finish(voice, `played (${name})`, '');
            synth.speak(u);
        });
        say(voice, T[language].playing);
        return () => synth.cancel();
    },
    live(voice) {
        const t = T[language], { engine, method } = ENGINE[voice], place = card(voice);
        if (method === 'chip' && !chipWorks) { finish(voice, 'not possible in this browser', t.impossible); return () => {}; }
        const worker = new Worker('./voice.js', { type: 'module' }), tapped = performance.now(), sources = [];
        let next = 0, waits = 0, waited = 0, made = 0, spoken = 0, firstAt = 0, ready, awake; let bar;
        navigator.wakeLock?.request('screen').then((lock) => { awake = lock; }).catch(() => {});
        const end = () => { worker.terminate(); awake?.release().catch(() => {}); bar?.remove(); sources.forEach((s) => { s.onended = null; s.stop(); }); };
        const numbers = () => `start ${((ready?.startMs ?? 0) / 1000).toFixed(1)} s, first sound ${(firstAt / 1000).toFixed(1)} s after that, ${made ? (spoken * 1000 / made).toFixed(2) : 0}x speech, ${waits} waits ${waited.toFixed(1)} s, ${ready?.threads} threads`;
        const fail = (message) => finish(voice, `failed: ${message}`, t.failed);
        worker.onerror = (event) => fail(event.message ?? 'worker');
        worker.onmessage = ({ data }) => {
            if (data.type === 'progress') { if (!bar) { bar = document.createElement('progress'); bar.max = 1; bar.setAttribute('aria-label', t.loading); place.append(bar); } bar.value = data.total ? data.got / data.total : 0; say(voice, data.got === data.total ? t.starting : `${t.loading} ${Math.round(data.got / 1e6)}${data.total ? ` / ${Math.round(data.total / 1e6)}` : ''} MB`); }
            if (data.type === 'ready') { bar?.remove(); ready = data; ready.at = performance.now(); say(voice, t.first); worker.postMessage({ do: 'say', sentences: PSALM[language] }); }
            if (data.type === 'sound') {
                const buffer = audio.createBuffer(1, data.samples.length, data.rate); buffer.copyToChannel(data.samples, 0);
                const source = audio.createBufferSource(); source.buffer = buffer; source.connect(audio.destination); sources.push(source);
                if (!data.i) { firstAt = performance.now() - ready.at; next = audio.currentTime + 0.05; say(voice, t.playing); } else if (audio.currentTime > next + 0.05) { waits++; waited += audio.currentTime - next; next = audio.currentTime; }
                source.start(next); next += buffer.duration + 0.25; made += data.ms; spoken += data.seconds;
                if (data.i === PSALM[language].length - 1) source.onended = () => finish(voice, numbers(), waits ? t.slow(waits) : t.smooth);
            }
            if (data.type === 'error') fail(data.message);
        };
        running.halfway = () => { if (made) { results[`${language} ${voice}`] = { ...results[`${language} ${voice}`], facts: `${numbers()} (stopped)` }; showResults(); } };
        say(voice, t.starting); worker.postMessage({ do: 'load', engine, method, language });
        return end;
    },
};

function press(voice) {
    const same = running?.voice === voice;
    if (running) { running.halfway?.(); say(running.voice, T[language].stopped); stop(''); }
    if (same) return;
    void audio.resume(); // Only a tap may switch the sound on
    const mine = running = { voice, end: () => {} };
    const button = $('[data-play]', card(voice)); button.textContent = T[language].stop; button.classList.remove('main');
    const end = (PLAYERS[voice] ?? PLAYERS.live)(voice); if (running === mine) mine.end = end; else end();
}

function showResults() {
    const lines = Object.entries(results).map(([key, { facts, rate }]) => { const [l, voice] = key.split(' '); return `${l.toUpperCase()} ${T.en.voices[voice][0]}: ${facts ?? '-'}${rate === undefined ? '' : ` -> ${T.en.rates[rate]}`}`; });
    $('#results').textContent = lines.length ? [...lines, device].join('\n') : T[language].none; $('#copy').disabled = !lines.length;
}
function show() {
    const t = T[language]; document.documentElement.lang = language; document.title = t.title;
    document.querySelectorAll('[data-t]').forEach((place) => { place.textContent = t[place.dataset.t]; });
    document.querySelectorAll('[data-lang]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.lang === language)));
    $('#cards').replaceChildren(...Object.entries(t.voices).map(([voice, [name, about]]) => {
        const place = document.createElement('section'); place.dataset.voice = voice;
        place.innerHTML = '<h2></h2><p class="soft"></p><button class="main" data-play></button><p class="status" role="status"></p><div class="row rate" role="group"><span></span></div>';
        $('h2', place).textContent = name; $('p', place).textContent = about; $('[data-play]', place).textContent = t.play; $('[data-play]', place).onclick = () => press(voice); $('[data-play]', place).setAttribute('aria-label', `${t.play}: ${name}`);
        $('.rate span', place).textContent = t.ask; $('.rate', place).setAttribute('aria-label', `${t.ask} ${name}`);
        t.rates.forEach((word, i) => { const button = document.createElement('button'); button.textContent = word; button.setAttribute('aria-pressed', String(results[`${language} ${voice}`]?.rate === i)); button.onclick = () => { results[`${language} ${voice}`] = { ...results[`${language} ${voice}`], rate: i }; place.querySelectorAll('.rate button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j))); showResults(); }; $('.rate', place).append(button); });
        return place;
    }));
    $('#note').textContent = ''; showResults();
}
document.querySelectorAll('[data-lang]').forEach((button) => { button.onclick = () => { if (running) { running.halfway?.(); stop(''); } language = button.dataset.lang; show(); }; });
$('#copy').onclick = () => navigator.clipboard.writeText($('#results').textContent).then(() => { $('#note').textContent = T[language].copied; }, () => { $('#note').textContent = T[language].select; });
$('#forget').onclick = async () => { if (running) stop(''); await caches.delete('voice-test-v1'); $('#note').textContent = T[language].forgotten; };
window.speechSynthesis?.getVoices();
show();
