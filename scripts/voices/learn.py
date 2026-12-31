"""Learns from the dictionary how an English word that is in no dictionary is probably spoken. See README.md.

    python scripts/voices/learn.py <work folder> [part of the names to hold back, for example 0.2]

It reads signs.txt (english.mjs signs) and names.en.txt, and writes guesser.json for english.mjs pack.
With names held back it only reports how many of them it gets right without having seen them.
Takes about half a minute on a graphics card.
"""
import base64
import json
import math
import random
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

WORK = Path(sys.argv[1])
HELD_BACK = float(sys.argv[2]) if len(sys.argv) > 2 else 0
LETTERS = " abcdefghijklmnopqrstuvwxyz'"
WIDTH, REACH, LAYERS = 128, 5, 6
MARGIN = 2  # Empty places on both sides of a word, as in src/voices/guessWord.ts
PLACES = 26
ROUNDS, AT_ONCE = 20, 1024
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
for seed in (torch.manual_seed, random.seed, np.random.seed):
    seed(1)


def plain(sign):
    return re.sub("[ˈˌ]", "", sign)


words = [line.split("\t") for line in (WORK / "signs.txt").read_text("utf8").split("\n")]
words = [(word, signs.split("|")) for word, signs in words if 1 < len(word) <= PLACES - 2 * MARGIN]
of_letter = defaultdict(Counter)
for word, signs in words:
    for letter, sign in zip(word, signs):
        of_letter[letter][plain(sign)] += 1


def split(word, written):
    """Which letter makes which part of what was written by hand: the most likely way."""
    best = {(0, 0): (0, None)}
    for i, letter in enumerate(word):
        total = sum(of_letter[letter].values())
        for j in range(len(written) + 1):
            if (i, j) not in best:
                continue
            for k in range(j, min(len(written), j + 7) + 1):
                if written[j:k] in ("ˈ", "ˌ"):
                    continue
                score = best[i, j][0] + math.log((of_letter[letter][plain(written[j:k])] + 0.001) / total)
                if (i + 1, k) not in best or score > best[i + 1, k][0]:
                    best[i + 1, k] = (score, j)
    parts, end = [], len(written)
    for i in range(len(word), 0, -1):
        start = best[i, end][1]
        parts.insert(0, written[start:end])
        end = start
    return parts


names = [line.split() for line in (Path(__file__).parent / "names.en.txt").read_text("utf8").splitlines() if line and line[0] != "#"]
names = [(word.lower(), split(word.lower(), written)) for word, written in names]
by_hand = {word for word, _ in names}
counts = Counter(sign for _, signs in words for sign in signs)
answers = [sign for sign, count in counts.items() if count >= 12]
answers += sorted({sign for _, signs in names for sign in signs} - set(answers))
number = {sign: index for index, sign in enumerate(answers)}
words = [(word, signs) for word, signs in words if word not in by_hand and all(sign in number for sign in signs)]
random.shuffle(words)
random.shuffle(names)
test_words, words = words[:4000], words[4000:]
cut = int(len(names) * HELD_BACK)
test_names, names = names[:cut], names[cut:]
print(len(words), "words,", len(names), "names,", len(answers), "answers")


def pack(rows):
    x = np.zeros((len(rows), PLACES), np.int64)
    y = np.full((len(rows), PLACES), -100, np.int64)
    for row, (word, signs) in enumerate(rows):
        for place, letter in enumerate(word):
            x[row, place + MARGIN] = LETTERS.index(letter)
        for place, sign in enumerate(signs):
            y[row, place + MARGIN] = number[sign]
    return torch.tensor(x).to(DEVICE), torch.tensor(y).to(DEVICE)


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.letters = nn.Embedding(len(LETTERS), WIDTH)
        self.near = nn.ModuleList(nn.Conv1d(WIDTH, WIDTH, REACH, padding=REACH // 2) for _ in range(LAYERS))
        self.even = nn.ModuleList(nn.BatchNorm1d(WIDTH) for _ in range(LAYERS))
        self.last = nn.Linear(WIDTH, len(answers))
        self.drop = nn.Dropout(0.1)

    def forward(self, x):
        # Behind the margin there is nothing, as in the app
        here = (torch.arange(PLACES, device=x.device)[None] < ((x > 0).sum(1) + 2 * MARGIN)[:, None]).float()[:, None]
        h = self.letters(x).transpose(1, 2) * here
        for near, even in zip(self.near, self.even):
            h = (h + self.drop(F.relu(even(near(h))))) * here
        return self.last(h.transpose(1, 2))


net = Net().to(DEVICE)
is_strong = torch.tensor(["ˈ" in sign for sign in answers]).to(DEVICE)


def percent_right(rows):
    if not rows:
        return "-"
    net.eval()
    x, _ = pack(rows)
    with torch.no_grad():
        p = net(x)
    strong = p.masked_fill(~is_strong, -1e9).max(-1)
    weak = p.masked_fill(is_strong, -1e9).max(-1)
    stressed = (strong.values - weak.values).masked_fill(x == 0, -1e9).argmax(-1)
    best, row = weak.indices, torch.arange(len(rows))
    best[row, stressed] = strong.indices[row, stressed]
    net.train()
    right = sum("".join(answers[a] for a in line[MARGIN : MARGIN + len(word)]) == "".join(signs) for line, (word, signs) in zip(best.tolist(), rows))
    return f"{100 * right / len(rows):.1f} %"


x, y = pack(words)
names_x, names_y = pack(names)
steps = ROUNDS * (len(words) // AT_ONCE)
optimizer = torch.optim.AdamW(net.parameters(), weight_decay=0.01)
schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, 4e-3, total_steps=steps)
started = time.time()
for _ in range(steps):
    some = torch.randint(0, len(x), (AT_ONCE,), device=DEVICE)
    named = torch.randint(0, len(names_x), (AT_ONCE // 16,), device=DEVICE)
    loss = F.cross_entropy(net(torch.cat([x[some], names_x[named]])).flatten(0, 1), torch.cat([y[some], names_y[named]]).flatten(), label_smoothing=0.05)
    optimizer.zero_grad()
    loss.backward()
    optimizer.step()
    schedule.step()
print(f"{time.time() - started:.0f} s. Right without having seen them: words {percent_right(test_words)}, names {percent_right(test_names)}")

if not HELD_BACK:
    n = {key: value.detach().cpu().numpy() for key, value in net.state_dict().items()}
    parts = [n["letters.weight"]]
    for i in range(LAYERS):
        # The evening out becomes a part of the numbers, so that the app does not have to do it
        scale = n[f"even.{i}.weight"] / np.sqrt(n[f"even.{i}.running_var"] + 1e-5)
        parts.append((n[f"near.{i}.weight"] * scale[:, None, None]).transpose(0, 2, 1).reshape(WIDTH, -1))
        parts.append(((n[f"near.{i}.bias"] - n[f"even.{i}.running_mean"]) * scale + n[f"even.{i}.bias"]).reshape(1, -1))
    parts += [n["last.weight"], n["last.bias"].reshape(1, -1)]
    rows = [row for part in parts for row in part]
    step_sizes = [float(f"{np.abs(row).max() / 126.9:.5g}") or 1.0 for row in rows]
    numbers = b"".join(np.round(row / step).astype(np.int8).tobytes() for row, step in zip(rows, step_sizes))
    guesser = {"letters": LETTERS, "answers": answers, "width": WIDTH, "reach": REACH, "layers": LAYERS, "steps": step_sizes, "numbers": base64.b64encode(numbers).decode()}
    (WORK / "guesser.json").write_text(json.dumps(guesser, ensure_ascii=False), "utf8")
    print(len(numbers), "numbers written")
