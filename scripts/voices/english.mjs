/**
 * The English words of the reading voices. See README.md in this folder.
 *
 *   node scripts/voices/english.mjs signs <folder with us_gold.json and us_silver.json> <work folder>
 *   node scripts/voices/english.mjs pack <work folder>
 *
 * `signs` finds out which letter makes which sound, and writes every word in the signs that the voices know.
 * Then learn.py learns from that how unknown words are spoken. `pack` writes public/voices/v1/english.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withEnding } from '../../src/voices/english.ts';

const NAMES = fileURLToPath(new URL('names.en.txt', import.meta.url));
const OUT = fileURLToPath(new URL('../../public/voices/v1/english.json', import.meta.url));

// ---- Which letter makes which sound -------------------------------------------------

const VOWELS = 'AIOWYiuæɑɔəɛɜɪʊʌᵻ';
const UNIT = new RegExp(`[ˈˌ]?(?:əɹ|ɜɹ|ᵊ[lnm]|[${VOWELS}])|[^ˈˌ]`, 'g');
const STRESS_BEFORE_CONSONANTS = new RegExp(`([ˈˌ])([^${VOWELS}ᵊ]+)(?=[${VOWELS}ᵊ])`, 'g');
const isVowel = (sound) => sound !== undefined && /[AIOWYiuæɑɔəɛɜɪʊʌᵻᵊ]/.test(sound);
const plain = (sound) => sound?.replace(/[ˈˌ]/g, '');
const unitsOf = (written) => written.replace(STRESS_BEFORE_CONSONANTS, '$2$1').match(UNIT) ?? [];

/** Each letter makes 0, 1 or 2 sounds. The most likely way through the word, for these scores. */
function bestWay(letters, sounds, score) {
    const best = Array.from({ length: letters.length + 1 }, () => new Float64Array(sounds.length + 1).fill(-Infinity));
    const taken = Array.from({ length: letters.length + 1 }, () => new Int8Array(sounds.length + 1));
    best[0][0] = 0;
    for (let i = 0; i < letters.length; i++) {
        for (let j = 0; j <= sounds.length; j++) {
            if (best[i][j] === -Infinity) continue;
            for (let count = 0; count <= 2 && j + count <= sounds.length; count++) {
                const sum = best[i][j] + score(letters[i], sounds.slice(j, j + count).join(' '));
                if (sum > best[i + 1][j + count]) [best[i + 1][j + count], taken[i + 1][j + count]] = [sum, count];
            }
        }
    }
    if (best[letters.length][sounds.length] === -Infinity) return null;
    const way = [];
    for (let i = letters.length, j = sounds.length; i > 0; i--) {
        const count = taken[i][j];
        j -= count;
        way.unshift([j, count]);
    }
    return way;
}

/** Learned from the words themselves: first a rough guess, then what was found counts, again and again. */
function align(words, rounds = 6) {
    let score = (letter, sounds) => {
        if (sounds === '') return -3;
        if (sounds.includes(' ')) return -7;
        if ('aeiouy'.includes(letter) !== isVowel(sounds)) return -8;
        return letter === sounds ? 0 : -1;
    };
    let ways;
    for (let round = 0; round < rounds; round++) {
        const found = new Map();
        const total = new Map();
        ways = words.map(([word, sounds]) => {
            const bare = sounds.map(plain);
            const way = bestWay([...word], bare, score);
            way?.forEach(([from, count], index) => {
                const key = `${word[index]}|${bare.slice(from, from + count).join(' ')}`;
                found.set(key, (found.get(key) ?? 0) + 1);
                total.set(word[index], (total.get(word[index]) ?? 0) + 1);
            });
            return way;
        });
        const chances = new Map([...found].map(([key, count]) => [key, Math.log(count / total.get(key[0]))]));
        score = (letter, sounds) => chances.get(`${letter}|${sounds}`) ?? -14;
    }
    return ways;
}

// ---- From the signs of the dictionary to those of the voices ------------------------

const SAME = { æ: 'a', A: 'eɪ', I: 'aɪ', O: 'əʊ', W: 'aʊ', Y: 'ɔɪ', u: 'uː', ʤ: 'dʒ', ʧ: 'tʃ', ᵻ: 'ɪ', 'ᵊl': 'əl', 'ᵊn': 'ən', 'ᵊm': 'əm', ʔ: 't', T: 't' };
/** British English has no r here, and the vowel before it changes: "near", "heart". */
const WITH_R = { ɑ: 'ɑː', ɔ: 'ɔː', O: 'ɔː', ɛ: 'eə', A: 'eə', æ: 'eə', ɪ: 'iə', i: 'iə', ʊ: 'ʊə', u: 'ʊə', I: 'aɪə', W: 'aʊə', ʌ: 'ɜː', ə: 'ə', Y: 'ɔɪə', ɜ: 'ɜː' };

function vowelBeforeR(sound, mark, rest) {
    if (sound === 'ɛ') return /^(ar(e|ia|iou|iu|ie|y|ing|ed)|air|ayer|eir|ere)/.test(rest) && rest !== 'ary' ? 'eə' : rest[0] === 'a' && mark === 'ˈ' ? 'a' : 'ɛ';
    if (sound === 'ɪ' || sound === 'i') return /^(irr|i|y)/.test(rest) && !/^ier/.test(rest) ? 'ɪ' : /^err/.test(rest) ? 'ɛ' : 'iə';
    if (sound === 'ɔ' || sound === 'O') return /^orr/.test(rest) ? 'ɒ' : 'ɔː';
    if (sound === 'ʊ' || sound === 'u') return 'ʊə';
    return undefined;
}

/** For each letter what the voices read. */
function signsOfLetters(word, sounds, way) {
    const letterOf = way.flatMap(([, count], index) => Array(count).fill(index));
    const stressed = sounds.findIndex((sound) => sound.startsWith('ˈ'));
    const signs = sounds.map((sound, index) => {
        const mark = sound.match(/^[ˈˌ]/)?.[0] ?? '';
        const bare = plain(sound);
        const before = plain(sounds[index - 1]);
        const next = plain(sounds[index + 1]);
        const at = letterOf[index];
        const letter = word[at];
        const rest = word.slice(at);
        const isAhead = index < stressed;

        if (bare === 'ʔ' && next === 'n') return 'tə'; // written
        if (bare === 'w' && before === 'ə' && word[letterOf[index - 1]] === 'u') return ''; // manual
        if (bare === 'ə' && letter === 'u' && next === 'w') return `${mark}uː`;
        if (bare === 'ɹ') return isVowel(before) && !/^(əɹ|ɜɹ|ᵊ)/.test(before) && !isVowel(next) ? '' : 'ɹ';
        if (bare === 'ɾ') return letter === 'd' ? 'd' : 't';
        if (bare === 'əɹ') return mark + (!isVowel(next) ? 'ə' : at === 0 && letter === 'a' ? 'ɐɹ' : 'əɹ');
        if (bare === 'ɜɹ') return mark + (!isVowel(next) ? 'ɜː' : /^(urr|our|orr)/.test(rest) && !/^.rr(ing|ed)/.test(rest) ? 'ʌɹ' : 'ɜːɹ');
        if (next === 'ɹ' && !isVowel(plain(sounds[index + 2])) && WITH_R[bare]) return mark + WITH_R[bare];
        const beforeR = next === 'ɹ' ? vowelBeforeR(bare, mark, rest) : undefined;
        if (beforeR) return mark + beforeR;
        if (bare === 'ɑ') return mark + (letter === 'o' || (letter === 'a' && 'wu'.includes(word[at - 1] ?? '-')) || rest.startsWith('au') ? 'ɒ' : 'ɑː');
        if (bare === 'ɔ') return mark + ((letter === 'o' && !/^o[aux]/.test(rest)) || /^ou(gh[^t]|gh$)/.test(rest) ? 'ɒ' : 'ɔː');
        if (bare === 'i') return mark + (mark ? 'iː' : letter === 'e' && at <= 2 && !isVowel(next) && isAhead ? 'ɪ' : 'i');
        if (bare === 'ə' && !mark) {
            if (at === 0 && letter === 'a') return 'ɐ';
            if ((letter === 'i' && !/^i[aeo]/.test(rest)) || (letter === 'e' && ((at <= 2 && isAhead) || /^e(t|ts|d|ds|dge|s)$/.test(rest)))) return 'ɪ';
        }
        return mark + (SAME[bare] ?? bare);
    });
    // "eaten", "certainly": a small vowel before the n
    signs.forEach((sign, index) => {
        if (sign === 'n' && /^[tdszvpbkɡfθʃð]$/.test(signs[index - 1] ?? '') && !isVowel(plain(sounds[index + 1]))) signs[index] = 'ən';
    });
    return way.map(([from, count]) => signs.slice(from, from + count).join(''));
}

function readDictionary(folder) {
    const words = new Map();
    // What comes later counts: gold was checked by hand. Small letters count before capitals: "Reading" is also a town
    for (const file of ['us_silver.json', 'us_gold.json']) {
        const entries = Object.entries(JSON.parse(readFileSync(join(folder, file), 'utf8'))).filter(([word]) => /^[A-Za-z][A-Za-z']+$/.test(word));
        const isSmall = ([word]) => word === word.toLowerCase();
        for (const [word, sounds] of [...entries.filter((entry) => !isSmall(entry) && !/^[A-Z']+$/.test(entry[0])), ...entries.filter(isSmall)]) {
            const usual = typeof sounds === 'string' ? sounds : sounds.DEFAULT;
            if (usual) words.set(word.toLowerCase(), unitsOf(usual));
        }
    }
    return [...words];
}

// ---- The two steps ------------------------------------------------------------------

const [step, ...folders] = process.argv.slice(2);

if (step === 'signs') {
    const [dictionary, work] = folders;
    const words = readDictionary(dictionary);
    const ways = align(words);
    const lines = words.flatMap(([word, sounds], index) => (ways[index] ? [`${word}\t${signsOfLetters(word, sounds, ways[index]).join('|')}`] : []));
    mkdirSync(work, { recursive: true });
    writeFileSync(join(work, 'signs.txt'), lines.join('\n'));
    console.log(`${lines.length} of ${words.length} words`);
} else if (step === 'pack') {
    const [work] = folders;
    const words = new Map(readFileSync(join(work, 'signs.txt'), 'utf8').split('\n').map((line) => line.split('\t')).map(([word, signs]) => [word, signs.replaceAll('|', '')]));
    for (const line of readFileSync(NAMES, 'utf8').split(/\r?\n/)) {
        if (!line || line.startsWith('#')) continue;
        const [word, signs] = line.split(' ');
        words.set(word.toLowerCase(), signs);
    }
    // What the app finds without help does not have to be in the file
    const kept = [...words].filter(([word, signs]) => withEnding(word, (stem) => words.get(stem)) !== signs).sort(([a], [b]) => (a < b ? -1 : 1));
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ words: kept.map((entry) => entry.join(' ')).join('\n'), guesser: JSON.parse(readFileSync(join(work, 'guesser.json'), 'utf8')) }));
    console.log(`${kept.length} of ${words.size} words, ${(readFileSync(OUT).length / 1e6).toFixed(1)} MB`);
} else console.error('Use "signs" or "pack", see the top of this file');
