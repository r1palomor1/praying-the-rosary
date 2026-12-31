/** Spanish in the signs that the voices know. Its spelling says nearly everything. */
export type Accent = 'mexico' | 'spain';

const words = (list: string) => new Set(list.split(' '));
/** They carry no stress in a sentence, or only a little. */
const WEAK = words('de y e o u la que el a los en se su del las con por al lo le tu sus te si me les mi mis nos tus quien os sin');
const HALF = words('porque para pero como sobre entre cuando hasta desde donde aunque mientras ante hacia nuestro nuestra nuestros nuestras');
const ODD: Record<string, string> = { méxico: 'mˈexiko', muy: 'mˈuj', y: 'i', jesús: 'xesˈus', yahvé: 'ʝaβˈe', yahveh: 'ʝaβˈe', israel: 'israˈel', selah: 'sˈela', edom: 'ˈeðom' };

const isVowel = (letter: string | undefined) => !!letter && 'aeiouáéíóú'.includes(letter);
const isSoft = (letter: string | undefined) => !!letter && 'eéií'.includes(letter);

interface Sound {
    sound: string;
    /** The vowel that a syllable is built around. */
    isCentre?: boolean;
    hasAccent?: boolean;
}

/** The sounds of a word. `before` is the last sound of the word before it, '' after a pause. */
function word(written: string, before: string, accent: Accent): string {
    const w = written.toLowerCase().normalize('NFC');
    if (Object.hasOwn(ODD, w)) return ODD[w];
    const isSpain = accent === 'spain';
    const all: Sound[] = [];
    let at = 0;
    const add = (sound: string, skip = 0) => {
        all.push({ sound });
        at += skip;
    };
    /** b, d and g are only hard after a pause or after m, n and l. */
    const soft = (hard: string, open: string, alsoAfter = '') => {
        const last = all.length ? all[all.length - 1].sound.slice(-1) : before;
        return last === '' || 'mnɲŋ'.includes(last) || alsoAfter.includes(last) ? hard : open;
    };
    for (; at < w.length; at++) {
        const letter = w[at];
        const next = w[at + 1];
        const two = letter + (next ?? '');
        if (two === 'ch') add('tʃ', 1);
        else if (two === 'll') add(isSpain ? 'ʎ' : at && isVowel(w[at - 1]) ? 'jj' : 'ʝ', 1);
        else if (two === 'rr') add('r', 1);
        else if (two === 'qu') add('k', 1);
        else if (letter === 'h') {
            if (next === 'u' && isVowel(w[at + 2])) add('w', 1);
            else if (next === 'i' && w[at + 2] === 'e') add('j', 1);
        } else if (two === 'gü') {
            add(soft('ɡ', 'ɣ'));
            add('w', 1);
        } else if (two === 'gu' && isSoft(w[at + 2])) add(soft('ɡ', 'ɣ'), 1);
        else if (letter === 'g') add(isSoft(next) ? 'x' : next && 'nm'.includes(next) ? 'ɡ' : soft('ɡ', 'ɣ'));
        else if (letter === 'c') {
            if (!isSoft(next)) add('k');
            else if (isSpain) add('θ');
            else if (w[at - 1] !== 's') add('s');
        } else if (letter === 'z') add(isSpain ? 'θ' : 's');
        else if (letter === 'j') add('x');
        else if (letter === 'ñ') add('ɲ');
        else if (letter === 'x') {
            if (at === 0) add('s');
            else if (next === 'c' && isSoft(w[at + 2])) add(isSpain ? 'ksθ' : 'ks', 1);
            else add('ks');
        } else if (letter === 'b' || letter === 'v') add((next && !isVowel(next) && !'rl'.includes(next)) || at === w.length - 1 ? 'b' : soft('b', 'β'));
        else if (letter === 'd') add(at === w.length - 1 ? 'd' : soft('d', 'ð'));
        else if (letter === 'r') add(at === 0 || 'nls'.includes(w[at - 1]) ? 'r' : 'ɾ');
        else if (letter === 'n') add(next && 'bvp'.includes(next) ? 'm' : next && 'gjx'.includes(next) ? 'ŋ' : 'n');
        else if (letter === 'y') add(isVowel(next) ? 'ʝ' : 'ɪ');
        else if (letter === 'ç') add('s');
        else if (isVowel(letter) || letter === 'ü') {
            const last = all[all.length - 1] as Sound | undefined;
            const isWeak = letter === 'i' || letter === 'u';
            if (isWeak && isVowel(next) && next !== letter) add(letter === 'i' ? 'j' : 'w'); // tierra, cuando
            else if (isWeak && last?.isCentre && isVowel(w[at - 1]) && w[at - 1] !== letter && !'íú'.includes(w[at - 1])) add(letter === 'i' ? 'ɪ' : 'ʊ'); // reina, causa
            else all.push({ sound: letter.normalize('NFD')[0], isCentre: true, hasAccent: 'áéíóú'.includes(letter) });
        } else if (/[a-z]/.test(letter)) add(letter);
    }

    const centres = all.flatMap(({ isCentre }, index) => (isCentre ? [index] : []));
    if (!centres.length) return all.map(({ sound }) => sound).join('');
    const written_ = all.findIndex(({ hasAccent }) => hasAccent);
    const stressed = written_ >= 0 ? written_ : centres.length > 1 && /[aeiouns]$/.test(w) ? centres[centres.length - 2] : centres[centres.length - 1];
    const marks = new Map<number, string>();
    if (HALF.has(w)) marks.set(stressed, 'ˌ');
    else if (!WEAK.has(w)) {
        marks.set(stressed, 'ˈ');
        const ahead = centres.indexOf(stressed);
        if (ahead >= 2) marks.set(centres[ahead >= 4 ? ahead % 2 : 0], 'ˌ');
        if (ahead >= 4) marks.set(centres[ahead - 2], 'ˌ');
    }
    return all.map(({ sound }, index) => (marks.get(index) ?? '') + sound).join('');
}

/** One piece of text between two marks. */
export function spanish(text: string, accent: Accent): string {
    const said: string[] = [];
    let before = '';
    for (const written of text.normalize('NFC').match(/[\p{L}\p{M}]+/gu) ?? []) {
        const now = word(written, before, accent);
        if (!now) continue;
        if (before.endsWith('n') && /^[ˈˌ]?b/.test(now)) said[said.length - 1] = said[said.length - 1].replace(/n$/, 'm'); // un beso
        said.push(now);
        before = now.slice(-1);
    }
    return said.join(' ');
}
