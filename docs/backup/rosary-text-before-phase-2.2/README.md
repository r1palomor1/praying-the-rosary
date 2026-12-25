# Backup of the full Rosary text

Made on 25 December 2026 from commit `6e96d7a`, before any wording of Phase 2.2 was changed. The Rosary text in it is the same as in the live app (commit `34c862c`).

**Do not edit anything in this folder.**

| File | What it is |
|---|---|
| `Rosary text EN.md`, `Rosary text ES.md` | The whole Rosary to read: every prayer, the Litany and all 20 mysteries |
| `rosary-text.json` | All 92 steps of the four Rosaries in both languages: what is shown and what is said. |
| `original-files/` | Exact copies of the program files that hold or show this text, with their checksums |

## Going back completely

1. Copy the files from `original-files/` over the ones in `src/`, without the ending `.txt`. The old commit has them too: `git show 6e96d7a:src/data/prayerData.ts`.
2. Recorded audio must then be made again for the phrases that changed, or be turned off, because it says the newer words.
3. Compare the result with `rosary-text.json`.

No saved progress, history or setting depends on these texts, so going back loses no data.
