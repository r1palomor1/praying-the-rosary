/** Spanish as it sounds in Latin America, in the signs that the voices know. Spanish spelling says nearly everything. */
const WEAK = new Set('de y e o u la que el a los en se su del las con por al lo le tu sus te si me les mi mis nos tus quien os sin'.split(' '));
const HALF = new Set('porque para pero como sobre entre cuando hasta desde donde aunque mientras ante hacia nuestro nuestra nuestros nuestras'.split(' '));
const ODD = { méxico: 'mˈexiko', muy: 'mˈuj', y: 'i' };
const VOWEL = 'aeiouáéíóú', PLAIN = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' };
const isVowel = (c) => c !== undefined && c !== '' && VOWEL.includes(c);
const NUMBERS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
export function inWords(n) {
    if (n < 30) return NUMBERS[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${NUMBERS[n % 10]}` : '');
    if (n < 1000) return n === 100 ? 'cien' : HUNDREDS[Math.floor(n / 100)] + (n % 100 ? ` ${inWords(n % 100)}` : '');
    if (n < 1e6) return `${n < 2000 ? '' : `${inWords(Math.floor(n / 1000))} `}mil${n % 1000 ? ` ${inWords(n % 1000)}` : ''}`;
    return [...String(n)].map((d) => NUMBERS[d]).join(' ');
}

/** The sounds of a word, each with its vowels marked. `before` is the last sound of the word before, '' after a pause. */
function word(written, before) {
    const w = written.toLowerCase().normalize('NFC');
    if (ODD[w]) return ODD[w];
    const s = []; // [sound, isNucleus, hasAccent]
    const last = () => s.at(-1)?.[0].at(-1) ?? before;
    const soft = (hard, open) => { const l = last(); return l === '' || 'mnɲŋ'.includes(l) ? hard : open; };
    for (let i = 0; i < w.length; i++) {
        const c = w[i], n = w[i + 1], two = c + (n ?? '');
        const add = (sound, skip = 0) => { s.push([sound, false, false]); i += skip; };
        if (two === 'ch') add('tʃ', 1);
        else if (two === 'll') { if (i && isVowel(w[i - 1])) add('jj', 1); else add('ʝ', 1); }
        else if (two === 'rr') add('r', 1);
        else if (two === 'qu') add('k', 1);
        else if (c === 'h') { if (n === 'u' && isVowel(w[i + 2])) { add('w', 1); } else if (n === 'i' && w[i + 2] === 'e') add('j', 1); }
        else if (two === 'gü') { add(soft('ɡ', 'ɣ')); add('w', 1); }
        else if (two === 'gu' && 'eéií'.includes(w[i + 2] ?? '-')) add(soft('ɡ', 'ɣ'), 1);
        else if (c === 'g') add('eéií'.includes(n ?? '-') ? 'x' : n && 'nm'.includes(n) ? 'ɡ' : soft('ɡ', 'ɣ'));
        else if (c === 'c') { if ('eéií'.includes(n ?? '-')) { if (w[i - 1] !== 's') add('s'); } else add('k'); }
        else if (c === 'z') add('s'); else if (c === 'j') add('x'); else if (c === 'ñ') add('ɲ');
        else if (c === 'x') { if (i === 0) add('s'); else { add('ks'); if (n === 'c' && 'eéií'.includes(w[i + 2] ?? '-')) i++; } }
        else if (c === 'b' || c === 'v') add(n && !isVowel(n) && !'rl'.includes(n) ? 'b' : i === w.length - 1 ? 'b' : soft('b', 'β'));
        else if (c === 'd') add(i === w.length - 1 ? 'd' : soft('d', 'ð'));
        else if (c === 'r') add(i === 0 || 'nls'.includes(w[i - 1]) ? 'r' : 'ɾ');
        else if (c === 'n') add(n && 'bvp'.includes(n) ? 'm' : n && 'gjx'.includes(n) ? 'ŋ' : 'n');
        else if (c === 'y') { if (isVowel(n)) add('ʝ'); else s.push(['ɪ', false, false]); }
        else if (c === 'w') add('w'); else if (c === 'k') add('k');
        else if (isVowel(c) || c === 'ü') {
            const accent = 'áéíóú'.includes(c), plain = PLAIN[c] ?? c, l = s.at(-1);
            if ('iu'.includes(c) && isVowel(n) && !(n === c)) add(c === 'i' ? 'j' : 'w');                         // tierra, cuando
            else if ('iu'.includes(c) && l?.[1] && isVowel(w[i - 1]) && w[i - 1] !== c && !'íú'.includes(w[i - 1])) add(c === 'i' ? 'ɪ' : 'ʊ');  // reina, causa
            else s.push([plain, true, accent]);
        } else if (/[a-z]/.test(c)) add(c);
    }
    const nuclei = s.flatMap(([, is], i) => (is ? [i] : []));
    if (!nuclei.length) return s.map(([x]) => x).join('');
    const accent = s.findIndex(([, , has]) => has);
    const stressed = accent >= 0 ? accent : nuclei.length > 1 && /[aeiouns]$/.test(w) ? nuclei.at(-2) : nuclei.at(-1);
    const marks = {};
    if (HALF.has(w)) marks[stressed] = 'ˌ';
    else if (!WEAK.has(w)) {
        marks[stressed] = 'ˈ';
        const ahead = nuclei.indexOf(stressed);
        if (ahead >= 2) marks[nuclei[ahead >= 4 ? ahead % 2 : 0]] = 'ˌ';
        if (ahead >= 4) marks[nuclei[ahead - 2]] = 'ˌ';
    }
    return s.map(([sound], i) => (marks[i] ?? '') + sound).join('');
}

/** One piece of text between two marks. */
export function spanish(text) {
    const words = text.replace(/\d+/g, (n) => inWords(Number(n))).match(/[\p{L}\p{M}]+/gu) ?? [];
    let before = ''; const said = [];
    for (const w of words) {
        const now = word(w, before);
        if (/n$/.test(before) && /^[ˈˌ]?b/.test(now)) said[said.length - 1] = said.at(-1).replace(/n$/, 'm');
        if (now) { said.push(now); before = now.at(-1); }
    }
    return said.join(' ');
}
