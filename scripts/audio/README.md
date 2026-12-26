# Recording the prayers

The recorded voices are made on a computer with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)
(Apache 2.0). The program and its model are **not** part of this project and are never sent to a phone.
Only the finished sound files are.

## Setting it up on Windows

You need Python 3.10 to 3.12, PyTorch, and `ffmpeg` on the path. In PowerShell, outside this project:

```powershell
mkdir C:\Users\<you>\kokoro-voice\model\voices
cd C:\Users\<you>\kokoro-voice
python -m venv --system-site-packages venv
venv\Scripts\python -m pip install kokoro==0.9.4 soundfile==0.14.0 spacy-curated-transformers==0.3.1
venv\Scripts\python -m pip install --no-deps https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl
```

`--system-site-packages` uses the PyTorch that is already installed. Without it, install `torch` too (large).

Then download from <https://huggingface.co/hexgrad/Kokoro-82M/tree/main>:

- `kokoro-v1_0.pth` (327 MB, SHA-256 begins with `496dba118d1a58f5`) and `config.json` into `model\`
- the voices, for example `voices/af_heart.pt` (0.5 MB each), into `model\voices\`

`render.py` works without a connection and never downloads anything by itself.

## Using it

From the folder of this project:

```powershell
node scripts/audio/extract-phrases.mjs
C:\Users\<you>\kokoro-voice\venv\Scripts\python scripts/audio/render.py samples --home C:\Users\<you>\kokoro-voice --out C:\Users\<you>\kokoro-voice\samples
python scripts/audio/sample_page.py C:\Users\<you>\kokoro-voice\samples "C:\Users\<you>\kokoro-voice\Choose the voices.html"
```

The voices that were chosen are in `voices.json`. This records everything and checks it, in about two minutes:

```powershell
C:\Users\<you>\kokoro-voice\venv\Scripts\python scripts/audio/render.py record --home C:\Users\<you>\kokoro-voice --out public/audio/v1
python scripts/audio/check.py public/audio/v1
npm test
```

## When something changes

- **The words of a prayer, or a new text:** run `extract-phrases.mjs`, then record with `--missing` and check. A test fails
  until that is done. `--missing` records only the new words. Every other recording stays exactly as it is.
- **The sound of the same words** (another voice, speed or pronunciation): first raise the number in
  `src/audio/recordings.ts` from `v1` to `v2`, for the folder and for the cache, and record into `public/audio/v2`.
  Phones keep the recordings they have, so with the same number they would go on using the old ones.
  This is only needed once a version with recordings is in use.

| File | What it is |
|---|---|
| `extract-phrases.mjs` | Writes `phrases.en.json` and `phrases.es.json`, everything that is recorded, from the app's own prayers |
| `voices.json` | The voices that were chosen, and their speed. The Litany has its own. |
| `render.py` | Makes the sound files, and `manifest.json`: which phrase is in which file, and how long it is |
| `check.py` | Measures every sound file: loudness, length, ends that are cut off, long silences and unusual speed |
| `overrides.json` | Words that the voice says wrongly, and what it is given to read instead. The text on screen never changes. |
| `sample_page.py`, `sample_page.html` | One page with all samples, to choose the voices |

A Spanish voice is written with its accent: `ef_dora.latin` or `ef_dora.spain`.
