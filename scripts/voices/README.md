# The voices that read aloud outside the Rosary

The Bible, the Daily Readings and the answers change every day, so they cannot be recorded. Someone can put a voice
on their device instead, and it speaks there, without internet. This folder makes what the app needs for that:
`public/voices/v1`. It is only needed when a voice, a name or a rule changes.

The code in the app is in `src/voices`. The way from a text to a sound:

| File in `src/voices` | What it does |
|---|---|
| `readingVoice.ts` | Cuts the text into parts, has them made ahead, and plays them. Used by `src/audio/audioOwner.ts`. |
| `readable.ts` | Writes numbers, short forms and Roman numbers in words |
| `voiceMaker.ts`, `voiceWorker.ts` | Start the voice beside the page, and ask it for one part after the other |
| `sounds.ts` | Puts the marks and the sounds of a sentence together, as the numbers that the voice knows |
| `english.ts`, `englishWords.ts`, `guessWord.ts` | English: a list of words, rules, and a small network for words that are in no list |
| `spanish.ts` | Spanish of Mexico and of Spain, all by rules |

## What you need

- Node 22, and `ffmpeg` on the path
- Python with `numpy`, `torch` and `onnxruntime`. The one for recording the prayers has them, see `scripts/audio/README.md`.
- The four voices from the addresses in `voices.json`, in one folder, as `kristin.onnx`, `kristin.onnx.json` and so on
- `us_gold.json` and `us_silver.json` of [misaki](https://github.com/hexgrad/misaki) (Apache 2.0). They come with `kokoro`:
  `venv\Lib\site-packages\misaki\data`
- From the package [onnxruntime-web](https://www.npmjs.com/package/onnxruntime-web) 1.31.1, folder `dist`, already in `public/voices/v1`:
  `ort.wasm.min.mjs` as `ort.mjs`, `ort-wasm-simd-threaded.mjs` as `ort-engine.mjs`, `ort-wasm-simd-threaded.wasm` as `ort-engine.wasm`

## Using it

```powershell
node scripts/voices/english.mjs signs <folder of misaki> <work folder>
python scripts/voices/learn.py <work folder>
node scripts/voices/english.mjs pack <work folder>
python scripts/voices/voices.py <folder of the voices>
npm test
```

**A name sounds wrong:** write it in `names.en.txt`, in the signs of the voices, and run everything again. In Spanish, words
that follow no rule are in `ODD` in `spanish.ts`.

Devices keep what they have. Once a version with these voices is in use, anything that changes in `public/voices/v1` needs
a new number: the folder, and `FOLDER` and `VOICE_CACHE` in `src/voices/voiceList.ts`.

## Good to know

- Kristin and John learned from British signs that were read by American people. So "heart" is written `hˈɑːt`, and sounds American.
- A voice reads only the signs and marks that it has learned. `marks` in `voices.json` says what it reads instead of the others.
- No part of eSpeak NG (GPL) is in the app. Nothing here was made with it.
- Only one core of the phone is used. That is still about four times faster than speech.
- `learn.py` gives slightly different numbers each time. That is no problem: `npm test` checks the result.
