"""Prepares the voices for the app. See README.md in this folder.

    python scripts/voices/voices.py <folder with <voice>.onnx and <voice>.onnx.json>

Stores the numbers of each voice with half the length. When the voice starts they are made long again,
so it calculates as before. Then it cuts each file into parts, so that an interrupted download goes on,
makes the voices equally loud, records a short sample of each, and writes public/voices/v1/list.json.
"""
import hashlib
import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
import onnxruntime

HERE = Path(__file__).parent
SOURCE = Path(sys.argv[1])
OUT = HERE.parent.parent / "public" / "voices" / "v1"
PART = 1_000_000
LOUDNESS = -18  # As the recorded prayers
QUIETEST_DIFFERENCE = 30  # Decibels between the voice and what halving changes
FLOAT, HALF = 1, 10


# ---- Just enough of the file format (protobuf) to change the numbers ----


def read_number(data, at):
    result = shift = 0
    while True:
        byte = data[at]
        at += 1
        result |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            return result, at


def number(n):
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    out.append(n)
    return bytes(out)


def fields(data):
    """Each field: its number, its value, and its bytes as they stand."""
    at = 0
    while at < len(data):
        start = at
        tag, at = read_number(data, at)
        if tag & 7 == 0:
            value, at = read_number(data, at)
        elif tag & 7 == 2:
            length, at = read_number(data, at)
            value, at = data[at : at + length], at + length
        else:
            length = {1: 8, 5: 4}[tag & 7]
            value, at = data[at : at + length], at + length
        yield tag >> 3, value, bytes(data[start:at])


def block(field, value):
    return number(field << 3 | 2) + number(len(value)) + bytes(value)


def plain(field, value):
    return number(field << 3) + number(value)


def halved(model):
    out = b""
    for field, value, whole in fields(memoryview(model)):
        if field != 7:  # Only the graph has numbers
            out += whole
            continue
        first, rest = [], []
        for part, inside, as_it_is in fields(value):
            tensor = list(fields(inside)) if part == 5 else []
            raw = next((v for f, v, _ in tensor if f == 9), None)
            if raw is None or len(raw) < 4096 or (2, FLOAT) not in [(f, v) for f, v, _ in tensor if f == 2]:
                rest.append(as_it_is)
                continue
            name = bytes(next(v for f, v, _ in tensor if f == 8))
            short = np.frombuffer(raw, "<f4").astype("<f2")
            assert np.isfinite(short).all(), name
            dimensions = b"".join(w for f, _, w in tensor if f == 1)
            rest.append(block(5, dimensions + plain(2, HALF) + block(8, name + b".half") + block(9, short.tobytes())))
            to_long = block(1, b"to") + plain(3, FLOAT) + plain(20, 2)
            first.append(block(1, block(1, name + b".half") + block(2, name) + block(3, name + b".long") + block(4, b"Cast") + block(5, to_long)))
        out += block(7, b"".join(first + rest))
    return out


# ---- Listening ----


def speaker(model, scales):
    session = onnxruntime.InferenceSession(model, providers=["CPUExecutionProvider"])

    def speak(signs, noise=True):
        feed = {
            "input": np.array([signs], np.int64),
            "input_lengths": np.array([len(signs)], np.int64),
            "scales": np.array(scales if noise else [0, scales[1], 0], np.float32),
        }
        return session.run(None, feed)[0].ravel()

    return speak


def write_wav(samples, rate, file):
    with wave.open(str(file), "wb") as out:
        out.setnchannels(1), out.setsampwidth(2), out.setframerate(rate)
        out.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())


def loudness(samples, rate, file):
    write_wav(samples, rate, file)
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(file), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, encoding="utf8").stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", said)[-1])


def about(path):
    data = path.read_bytes()
    return {"file": path.relative_to(OUT).as_posix(), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


voices = json.loads((HERE / "voices.json").read_text("utf8"))
listing = {"voices": {}, "shared": {"all": [about(OUT / "ort.mjs"), about(OUT / "ort-engine.mjs"), about(OUT / "ort-engine.wasm")], "en": [about(OUT / "english.json")], "es": []}}
work = SOURCE / "work"
work.mkdir(exist_ok=True)
for voice, facts in voices.items():
    original = (SOURCE / f"{voice}.onnx").read_bytes()
    config = json.loads((SOURCE / f"{voice}.onnx.json").read_text("utf8"))
    signs = {sign: numbers[0] for sign, numbers in config["phoneme_id_map"].items()}
    small = halved(original)

    # The same sentences for each voice of a language, from the rules of the app
    node = subprocess.run(["node", str(HERE / "sentences.mjs"), facts["language"], json.dumps({"signs": signs, "marks": facts["marks"], "accent": facts.get("accent")})], capture_output=True, text=True, encoding="utf8")
    sentences = json.loads(node.stdout)
    before, after = speaker(original, facts["scales"]), speaker(small, facts["scales"])
    one, two = before(sentences[0], noise=False), after(sentences[0], noise=False)
    difference = 10 * math.log10((one**2).mean() / ((one - two) ** 2).mean())
    assert difference > QUIETEST_DIFFERENCE, f"{voice}: only {difference:.0f} dB"
    speech = np.concatenate([after(sentence) for sentence in sentences])
    rate = config["audio"]["sample_rate"]
    measured = loudness(speech, rate, work / f"{voice}.wav")

    (OUT / voice).mkdir(parents=True, exist_ok=True)
    for old in (OUT / voice).glob("*.bin"):
        old.unlink()
    parts = []
    for index, start in enumerate(range(0, len(small), PART)):
        path = OUT / voice / f"{index:02}.bin"
        path.write_bytes(small[start : start + PART])
        parts.append(about(path))

    # For "Listen", before anything large is downloaded
    gain = round(10 ** ((LOUDNESS - measured) / 20), 3)
    sample = np.concatenate([np.append(after(sentence), np.zeros(rate // 5)) for sentence in sentences[:2]]) * gain
    write_wav(sample, rate, work / "sample.wav")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(work / "sample.wav"), "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", str(OUT / voice / "sample.m4a")], check=True)
    parts.append(about(OUT / voice / "sample.m4a"))
    listing["voices"][voice] = {
        **{key: facts[key] for key in ("language", "gender", "name", "marks", "scales")},
        **({"accent": facts["accent"]} if "accent" in facts else {}),
        "rate": rate,
        "gain": gain,
        "sample": round(len(sample) / rate, 2),
        "signs": signs,
        "files": parts,
    }
    print(f"{voice}: {len(original) / 1e6:.1f} -> {len(small) / 1e6:.1f} MB, difference {difference:.0f} dB below the voice, {measured} LUFS, {len(speech) / rate:.0f} s")
(OUT / "list.json").write_text(json.dumps(listing, ensure_ascii=False, separators=(",", ":")), "utf8")
