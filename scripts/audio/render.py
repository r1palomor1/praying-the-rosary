"""Records the prayers with Kokoro-82M. How to set it up: scripts/audio/README.md

    render.py samples --home <kokoro folder> --out <folder>
        the voices to choose from, saying the same prayers
    render.py record --home <kokoro folder> --out public/audio/v1 [--missing | --ids <file>]
        every phrase in the voices of voices.json, and a manifest for each language
        --missing: only the phrases that have no recording yet. The others stay as they are.
        --ids: only the phrases whose ids are in this file, one on each line

It never downloads anything: the voice program and its files are in the kokoro folder, outside this project.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ['HF_HUB_OFFLINE'] = '1'

import numpy as np  # noqa: E402

HERE = Path(__file__).parent
SAMPLE_RATE = 24000
PACE = 0.9  # A calm prayer pace. 1 is how fast these voices speak by themselves. voices.json may have others.
SILENCE = 0.06  # Seconds of silence kept at both ends of a clip
LOUDNESS = -18.0  # LUFS
PEAK = -4.0  # dBFS. AAC adds up to 3 dB to the peaks.
LANGUAGES = {'en': 'a', 'es': 'e'}
SPANISH = {'spain': 'es', 'latin': 'es-419'}  # The accents of the Spanish voices
CANDIDATES = {
    'en': ['af_bella', 'af_heart', 'am_michael'],
    'es': [f'{voice}.{accent}' for accent in SPANISH for voice in ('ef_dora', 'em_alex', 'em_santa')],
}

# What the samples say: the beginning of phrases in phrases.<language>.json
SAMPLES = {
    'en': {
        'our-father': ['Our Father, Who', 'Thy Kingdom', 'Thy Will', 'Give us this day'],
        'hail-mary': ['Hail Mary, full', 'Holy Mary, Mother of God, pray'],
        'mystery': ['First Mystery: The Annunciation', 'Luke, chapter 1.', 'And in the sixth month', 'And the angel being come in', 'Fruit of the mystery: Humility'],
        'litany': ['Mirror of justice', 'Pray for us.', 'Tower of ivory', 'Pray for us.', 'Solace of Migrants', 'Pray for us.', 'Ark of the covenant', 'Pray for us.', 'Queen assumed', 'Pray for us.'],
        'hard-words': ['Who was conceived by the Holy Spirit', 'Hail, holy Queen', 'To thee do we cry', 'We fly to your patronage'],
    },
    'es': {
        'our-father': ['Padre nuestro, que', 'Danos hoy'],
        'hail-mary': ['Dios te salve, María, llena', 'Santa María, Madre de Dios, ruega'],
        'mystery': ['Primer Misterio: La Encarnación', 'Lucas, capítulo 1.', 'Estando ya Isabel', 'Dios te salve, ¡oh', 'Fruto del misterio: Humildad'],
        'litany': ['Espejo de justicia', 'Ruega por nosotros.', 'Torre de marfil', 'Ruega por nosotros.', 'Consuelo de los migrantes', 'Ruega por nosotros.', 'Arca de la', 'Ruega por nosotros.', 'Reina asunta', 'Ruega por nosotros.'],
        'hard-words': ['Creo en Jesucristo', 'Dios te salve, Reina', '¡Ea, pues'],
    },
}


def load_json(name):
    return json.loads((HERE / name).read_text(encoding='utf-8'))


class Voices:
    """Kokoro, with the pronunciations of overrides.json."""

    def __init__(self, home: Path):
        import torch
        from kokoro import KModel, KPipeline
        from misaki.espeak import EspeakG2P
        self.home = home
        device = 'cuda' if torch.cuda.is_available() else 'cpu'
        torch.manual_seed(0)
        repo = 'hexgrad/Kokoro-82M'
        self.model = KModel(repo_id=repo, config=str(home / 'model/config.json'), model=str(home / 'model/kokoro-v1_0.pth')).to(device).eval()
        self.pipelines = {language: KPipeline(lang_code=code, repo_id=repo, model=self.model) for language, code in LANGUAGES.items()}
        self.accents = {accent: EspeakG2P(language=code) for accent, code in SPANISH.items()}
        self.overrides = load_json('overrides.json')

    def spoken(self, language: str, text: str) -> str:
        """What the voice is given to read. The text on screen is never changed."""
        overrides = self.overrides[language]
        if not overrides:
            return text
        longest_first = '|'.join(re.escape(words) for words in sorted(overrides, key=len, reverse=True))
        return re.sub(rf'(?<!\w)({longest_first})(?!\w)', lambda found: overrides[found[0].lower()], text, flags=re.IGNORECASE)

    def say(self, language: str, voice: str, text: str, pace: float = PACE):
        """The sound of one phrase, and the phonemes that were said. A Spanish voice is written with its accent: ef_dora.latin"""
        name, _, accent = voice.partition('.')
        pipeline = self.pipelines[language]
        if accent:
            pipeline.g2p = self.accents[accent]
        results = list(pipeline(self.spoken(language, text), voice=str(self.home / f'model/voices/{name}.pt'), speed=pace, split_pattern=None))
        for result in results:
            if len(result.phonemes) >= 510:
                sys.exit(f'Too long for one breath, its end would be missing: {text}')
        return np.concatenate([result.audio.cpu().numpy() for result in results]), ' '.join(result.phonemes for result in results)


def trimmed(audio):
    """Without the silence around the words, except for a very short one."""
    size = SAMPLE_RATE // 100
    frames = audio[: len(audio) // size * size].reshape(-1, size)
    loud = np.flatnonzero(np.sqrt((frames ** 2).mean(axis=1)) > np.abs(audio).max() * 0.01)
    keep = int(SILENCE * SAMPLE_RATE)
    first, last = loud[0] * size, (loud[-1] + 1) * size
    padded = np.concatenate([np.zeros(keep, audio.dtype), audio, np.zeros(keep, audio.dtype)])
    clip = padded[first: last + 2 * keep].copy()
    fade = np.linspace(0, 1, keep // 2)
    clip[: len(fade)] *= fade
    clip[-len(fade):] *= fade[::-1]
    return clip


def ffmpeg(audio, *arguments):
    source = ['-f', 'f32le', '-ar', str(SAMPLE_RATE), '-ac', '1', '-i', 'pipe:0']
    done = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *source, *arguments], input=audio.astype('<f4').tobytes(), capture_output=True)
    if done.returncode != 0:
        sys.exit(done.stderr.decode('utf-8', 'replace'))
    return done.stderr.decode('utf-8', 'replace')


def save(audio, path: Path, bitrate='48k'):
    """Makes it as loud as all the others and writes it as AAC. Returns its length in seconds."""
    # Very short clips are repeated for the measurement, which needs some seconds of sound
    long_enough = np.tile(audio, max(1, int(np.ceil(3 * SAMPLE_RATE / len(audio)))))
    path.parent.mkdir(parents=True, exist_ok=True)
    gain, louder = 0.0, 'anull'
    for limit in (PEAK, PEAK - 2, PEAK - 4):  # Lower only for a clip whose peaks AAC raised too much
        for _ in range(3):  # Cutting the peaks makes it a little softer again
            loudness = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', ffmpeg(long_enough, '-af', f'{louder},ebur128', '-f', 'null', '-'))[-1])
            gain += LOUDNESS - loudness
            louder = f'volume={gain}dB,alimiter=limit={10 ** (limit / 20)}:level=disabled'
        ffmpeg(audio, '-af', louder, '-c:a', 'aac', '-b:a', bitrate, '-ar', str(SAMPLE_RATE), '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', str(path))
        measured = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, check=True)
        if float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', measured.stderr.decode('utf-8', 'replace'))[-1]) < 0:
            break
    return round(len(audio) / SAMPLE_RATE, 3)


def samples(voices: Voices, out: Path):
    listed, lengths, spoken = [], {}, {}
    with ThreadPoolExecutor(8) as pool:
        for language, prayers in SAMPLES.items():
            phrases = load_json(f'phrases.{language}.json')
            for prayer, beginnings in prayers.items():
                for place, beginning in enumerate(beginnings):
                    phrase = next((p for p in phrases if p['text'] == beginning), None) or next((p for p in phrases if p['text'].startswith(beginning)), None)
                    if phrase is None:
                        sys.exit(f'No phrase begins with: {beginning}')
                    for voice in CANDIDATES[language]:
                        path = out / language / voice / f"{phrase['id']}.m4a"
                        if path not in lengths:
                            audio, spoken[path] = voices.say(language, voice, phrase['text'])
                            lengths[path] = pool.submit(save, trimmed(audio), path)
                        listed.append({'language': language, 'prayer': prayer, 'place': place, 'voice': voice, 'file': path, **phrase})
        lengths = {path: length.result() for path, length in lengths.items()}
    for x in listed:
        path = x['file']
        x.update(file=path.relative_to(out).as_posix(), length=lengths[path], phonemes=spoken[path])
    (out / 'samples.json').write_text(json.dumps(listed, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(lengths)} files, {sum(lengths.values()):.0f} seconds')


def record(voices: Voices, out: Path, only: set | None, keep: bool):
    chosen = load_json('voices.json')
    for language in LANGUAGES:
        phrases = [p for p in load_json(f'phrases.{language}.json') if only is None or p['id'] in only]
        manifest_file = out / language / 'manifest.json'
        kept = dict(json.loads(manifest_file.read_text(encoding='utf-8'))['clips'].values()) if keep and manifest_file.exists() else {}
        with ThreadPoolExecutor(8) as pool:
            lengths = {}
            for phrase in phrases:
                if phrase['id'] in kept:
                    continue
                pace = chosen[language]['pace']['litany' if phrase.get('litany') else 'prayers']
                audio, _ = voices.say(language, chosen[language][phrase['role']], phrase['text'], pace)
                lengths[phrase['id']] = pool.submit(save, trimmed(audio), out / language / f"{phrase['id']}.m4a")
            made = {name: length.result() for name, length in lengths.items()}
        lengths = {p['id']: made.get(p['id'], kept.get(p['id'])) for p in phrases}
        # What is left of a text that has changed
        if only is None:
            for path in (out / language).glob('*.m4a'):
                if path.stem not in lengths:
                    path.unlink()
        size = sum((out / language / f'{name}.m4a').stat().st_size for name in lengths)
        manifest = {'bytes': size, 'clips': {f"{p['role']}|{p['text']}": [p['id'], lengths[p['id']]] for p in phrases}}
        manifest_file.write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        print(f'{language}: {len(lengths)} files ({len(made)} new), {sum(lengths.values()) / 60:.1f} minutes, {size / 1e6:.1f} MB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['samples', 'record'])
    parser.add_argument('--home', type=Path, required=True, help='the kokoro folder')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--ids', type=Path)
    parser.add_argument('--missing', action='store_true')
    options = parser.parse_args()
    if options.command == 'samples':
        samples(Voices(options.home), options.out)
    else:
        record(Voices(options.home), options.out, set(options.ids.read_text().split()) if options.ids else None, options.missing)
