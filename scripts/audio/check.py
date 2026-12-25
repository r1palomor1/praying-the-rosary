"""Listens to every recording with ffmpeg and reports what a person would hear as wrong:
another loudness, a wrong length, words cut off at an end, a long silence inside, or an unusual speed.

    check.py public/audio/v1 [language ...]
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

RATE = 24000


def ffmpeg(*arguments):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', *arguments], capture_output=True, check=True)


def measure(path: Path, words: str, length: float):
    sound = np.frombuffer(ffmpeg('-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-').stdout, '<f4')
    # Very short ones are repeated for the measurement, which needs some seconds of sound
    repeated = ffmpeg('-stream_loop', '3', '-i', str(path), '-af', 'ebur128', '-f', 'null', '-').stderr.decode('utf-8', 'replace')
    once = ffmpeg('-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-').stderr.decode('utf-8', 'replace')
    frames = sound[: len(sound) // 240 * 240].reshape(-1, 240)
    quiet = np.sqrt((frames ** 2).mean(axis=1)) < 0.004
    loud = np.flatnonzero(~quiet)
    inside = longest = 0
    for is_quiet in quiet[loud[0]: loud[-1]]:
        inside = inside + 1 if is_quiet else 0
        longest = max(longest, inside)
    return {
        'words': words,
        'length': len(sound) / RATE,
        'expected': length,
        'loudness': float(re.findall(r'I:\s+(-?[\d.]+) LUFS', repeated)[-1]),
        'peak': float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', once)[-1]),
        'ends': float(np.sqrt(np.mean(np.concatenate([sound[:240], sound[-240:]]) ** 2))),
        'inside': longest / 100,
        'speed': len(words) / length,
    }


def problems(x):
    if abs(x['loudness'] + 18) > 1:
        yield f"loudness {x['loudness']}"
    if x['peak'] > 0:
        yield f"peak {x['peak']}"
    if abs(x['length'] - x['expected']) > 0.1:
        yield f"length {x['length']:.2f} instead of {x['expected']:.2f}"
    if x['ends'] > 0.01:
        yield 'not silent at its ends, so a word may be cut off'
    if x['inside'] > 0.9:
        yield f"silence of {x['inside']} s inside"
    if len(x['words']) > 25 and not 11 < x['speed'] < 20:
        yield f"{x['speed']:.1f} letters a second"


def main(folder: Path, languages):
    found = 0
    for language in languages or ['en', 'es']:
        clips = json.loads((folder / language / 'manifest.json').read_text(encoding='utf-8'))['clips']
        files = {path.stem for path in (folder / language).glob('*.m4a')}
        listed = {name for name, _ in clips.values()}
        for name in files ^ listed:
            found += 1
            print(f"{language}: {name} is {'missing' if name in listed else 'not in the manifest'}")
        with ThreadPoolExecutor(8) as pool:
            results = list(pool.map(lambda clip: measure(folder / language / f'{clip[1][0]}.m4a', clip[0].split('|', 1)[1], clip[1][1]), clips.items()))
        for x in results:
            for problem in problems(x):
                found += 1
                print(f"{language}: {problem}: {x['words'][:90]}")
        span = lambda key: f"{min(x[key] for x in results):.1f} to {max(x[key] for x in results):.1f}"
        print(f"{language}: {len(results)} recordings, loudness {span('loudness')} LUFS, peaks up to {max(x['peak'] for x in results)} dBFS")
    return found


if __name__ == '__main__':
    sys.exit(1 if main(Path(sys.argv[1]), sys.argv[2:]) else 0)
