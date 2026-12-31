/**
 * English in the signs that the voices know. They learned from British signs that were read by
 * American people, so "father" is written fˈɑːðə and sounds American.
 *
 * The words come from a dictionary; here are the endings, the small words that are hardly
 * stressed in a sentence, and the words that are spoken in two ways.
 */
export interface EnglishWords {
    /** The sounds of a word in small letters, if the dictionary has it. */
    find: (word: string) => string | undefined;
    guess: (word: string) => string;
}

/** In a sentence, and at its end if that is different. */
const SMALL: Record<string, string | [string, string]> = {
    the: 'ðə', a: 'ɐ', an: 'ɐn', and: 'and', of: 'ɒv', to: ['tə', 'tuː'], in: ['ɪn', 'ˈɪn'], for: 'fɔː', with: 'wɪð', from: 'fɹɒm', by: ['baɪ', 'bˈaɪ'],
    at: 'at', on: ['ˌɒn', 'ˈɒn'], as: 'az', or: 'ɔː', nor: 'nˈɔː', but: 'bˌʌt', if: 'ɪf', than: 'ðɐn', so: ['sˌəʊ', 'sˈəʊ'], up: ['ˌʌp', 'ˈʌp'], down: ['dˌaʊn', 'dˈaʊn'],
    into: 'ˌɪntʊ', over: ['ˌəʊvə', 'ˈəʊvə'], under: 'ˌʌndə', through: ['θɹuː', 'θɹˈuː'], before: ['bɪfˌɔː', 'bɪfˈɔː'], about: ['ɐbˌaʊt', 'ɐbˈaʊt'], among: 'ɐmˌʌŋ', upon: 'əpˌɒn',
    i: ['aɪ', 'ˈaɪ'], you: 'juː', he: 'hiː', she: 'ʃiː', it: 'ɪt', we: 'wiː', they: 'ðeɪ', me: 'mˌiː', him: 'hˌɪm', her: 'hɜː', us: 'ˌʌs', them: 'ðˌɛm',
    my: 'maɪ', your: 'jɔː', his: ['hɪz', 'hˈɪz'], its: 'ɪts', our: 'ˌaʊə', their: 'ðeə', thee: 'ðiː', thy: 'ðaɪ', whose: 'hˌuːz', who: ['hˌuː', 'hˈuː'], whom: 'hˌuːm',
    is: ['ɪz', 'ˈɪz'], am: 'am', are: 'ɑː', was: 'wɒz', were: 'wɜː', be: ['biː', 'bˈiː'], been: 'bɪn', being: ['bˌiːɪŋ', 'bˈiːɪŋ'],
    have: ['hav', 'hˈav'], has: ['hɐz', 'hˈaz'], had: ['had', 'hˈad'], having: 'hˌavɪŋ', will: ['wɪl', 'wˈɪl'], would: ['wʊd', 'wˈʊd'], shall: 'ʃˌal', should: 'ʃˌʊd',
    can: ['kan', 'kˈan'], could: ['kʊd', 'kˈʊd'], may: ['mˌeɪ', 'mˈeɪ'], might: ['mˌaɪt', 'mˈaɪt'], not: ['nˌɒt', 'nˈɒt'], do: ['duː', 'dˈuː'], does: ['dʌz', 'dˈʌz'],
    that: ['ðat', 'ðˈat'], this: ['ðɪs', 'ðˈɪs'], these: ['ðiːz', 'ðˈiːz'], those: 'ðəʊz', there: ['ðeə', 'ðˈeə'], which: 'wˌɪtʃ', what: 'wɒt', when: 'wˌɛn', where: 'wˌeə',
    while: 'wˌaɪl', why: ['wˌaɪ', 'wˈaɪ'], how: ['hˌaʊ', 'hˈaʊ'], any: 'ˌɛni', some: 'sˌʌm', though: 'ðˌəʊ', without: 'wɪðˌaʊt', within: ['wɪðˌɪn', 'wɪðˈɪn'], between: 'bɪtwˌiːn',
    go: ['ɡˌəʊ', 'ɡˈəʊ'], went: ['wɛnt', 'wˈɛnt'], made: ['mˌeɪd', 'mˈeɪd'], make: 'mˌeɪk', put: ['pˌʊt', 'pˈʊt'], get: 'ɡɛt', got: 'ɡɒt', became: 'bɪkˌeɪm', become: 'bɪkˌʌm',
};

/** These run together. */
const TOGETHER: Record<string, string> = {
    'of the': 'ɒvðə', 'in the': 'ɪnðə', 'for the': 'fəðə', 'on the': 'ɒnðə', 'from the': 'fɹʌmðə', 'with the': 'wɪððə', 'that the': 'ðatðə', 'was the': 'wʌzðə', 'was a': 'wʌzɐ',
    'out of': 'ˌaʊtəv', 'i am': 'aɪɐm', 'to be': 'təbi', 'for a': 'fəɹə', 'of a': 'əvə', 'have not': 'hɐvnˌɒt', 'have been': 'hɐvbɪn', 'has been': 'hɐzbɪn', 'had been': 'hɐdbɪn',
    'there was': 'ðeəwˌɒz', 'i shall': 'aɪʃˌal',
};

const words = (list: string) => new Set(list.split(' '));
const HELPERS = words('to will shall would should can could may might must do does did let please don\'t didn\'t won\'t cannot can\'t shouldn\'t wouldn\'t let\'s never');
const PEOPLE = words('i you we they who');
const OWNERS = words('the a an my your his her its our their this that every each no any of whose thy');
const HAVE = words('have has had having haven\'t hasn\'t hadn\'t was were is are be been being');
const ONE = words('is are be art one ones mother virgin sacrament trinity lady saint john who hope');

/** Words that are written alike and spoken in two ways. `before` are the words before it, the nearest one first. */
const TWO_WAYS: Record<string, (before: string[], after: string) => string> = {
    read: (before) => {
        for (const word of before.slice(0, 4)) {
            if (HAVE.has(word) || word === 'he' || word === 'she') return 'ɹˈɛd';
            if (HELPERS.has(word)) return 'ɹˈiːd';
        }
        return before[0] && !PEOPLE.has(before[0]) ? 'ɹˈɛd' : 'ɹˈiːd';
    },
    live: (_, after) => (/^(coals?|goats?|animals?|birds?|ones?|streams?|broadcasts?|music)$/.test(after) ? 'lˈaɪv' : 'lˈɪv'),
    lives: ([last = ''], after) => (OWNERS.has(last) || after === 'of' || /^(many|human|these|those|own|daily|men\S*|for)$/.test(last) ? 'lˈaɪvz' : 'lˈɪvz'),
    use: ([last = '']) => (OWNERS.has(last) || /^(for|good|common|make|in)$/.test(last) ? 'jˈuːs' : 'jˈuːz'),
    used: (_, after) => (after === 'to' ? 'jˈuːst' : 'jˈuːzd'),
    close: ([last = ''], after) => (HELPERS.has(last) || /^(the|your|his|my|up|their|our|it)$/.test(after) ? 'klˈəʊz' : /^(to|by|friends?|relatives?|together)$/.test(after) || last === 'so' ? 'klˈəʊs' : 'klˈəʊz'),
    bow: ([last = ''], after) => ((OWNERS.has(last) || /^(with|and|battle|strong)$/.test(last)) && !/^(down|before|to|himself|themselves|yourselves|low)$/.test(after) ? 'bˈəʊ' : 'bˈaʊ'),
    bows: ([last = '']) => (OWNERS.has(last) || /^(with|and|carry|carried|have|took|strong)$/.test(last) ? 'bˈəʊz' : 'bˈaʊz'),
    tear: ([last = '']) => (OWNERS.has(last) ? 'tˈiə' : 'tˈeə'),
    tears: ([last = ''], after) => (/^(he|she|it|who)$/.test(last) || /^(down|apart|up|open)$/.test(after) ? 'tˈeəz' : 'tˈiəz'),
    lead: ([last = '']) => (/^(of|like|iron|tin)$/.test(last) ? 'lˈɛd' : 'lˈiːd'),
    desert: ([last = '']) => (HELPERS.has(last) || PEOPLE.has(last) ? 'dɪzˈɜːt' : 'dˈɛzət'),
    present: ([last = '']) => (HELPERS.has(last) || PEOPLE.has(last) ? 'pɹɪzˈɛnt' : 'pɹˈɛzənt'),
    rebel: ([last = '']) => (OWNERS.has(last) ? 'ɹˈɛbəl' : 'ɹɪbˈɛl'),
    increase: ([last = '']) => (OWNERS.has(last) || last === 'great' ? 'ˈɪnkɹiːs' : 'ɪnkɹˈiːs'),
    conduct: ([last = '']) => (OWNERS.has(last) || last === 'good' ? 'kˈɒndʌkt' : 'kəndˈʌkt'),
    produce: ([last = '']) => (OWNERS.has(last) ? 'pɹˈɒduːs' : 'pɹədˈuːs'),
    record: ([last = '']) => (HELPERS.has(last) ? 'ɹɪkˈɔːd' : 'ɹˈɛkəd'),
    object: ([last = '']) => (HELPERS.has(last) || PEOPLE.has(last) ? 'əbdʒˈɛkt' : 'ˈɒbdʒɛkt'),
    perfect: ([last = '']) => (HELPERS.has(last) ? 'pəfˈɛkt' : 'pˈɜːfəkt'),
    separate: ([last = '']) => (OWNERS.has(last) || HAVE.has(last) ? 'sˈɛpɹət' : 'sˈɛpəɹˌeɪt'),
    content: ([last = '']) => (HAVE.has(last) ? 'kəntˈɛnt' : 'kˈɒntɛnt'),
    excuse: ([last = '']) => (OWNERS.has(last) || last === 'without' ? 'ɪkskjˈuːs' : 'ɪkskjˈuːz'),
    wind: ([last = '']) => (last === 'to' ? 'wˈaɪnd' : 'wˈɪnd'),
    learned: (_, after) => (/^(men|man|one|ones|person)$/.test(after) ? 'lˈɜːnɪd' : 'lˈɜːnd'),
    aged: ([last = ''], after) => (last === 'the' || /^(men|man|women|woman|parents|father|mother|person)$/.test(after) ? 'ˈeɪdʒɪd' : 'ˈeɪdʒd'),
    blessed: ([last], after) => (!last || ONE.has(after) || /^(the|most|this|our|o|and)$/.test(last) && after !== 'him' && after !== 'them' && after !== 'it' ? 'blˈɛsɪd' : 'blˈɛst'),
    cursed: ([last], after) => (!last || after === 'is' || /^(this|the)$/.test(last) ? 'kˈɜːsɪd' : 'kˈɜːst'),
    beloved: () => 'bɪlˈʌvɪd',
};

const LETTERS: Record<string, string> = {
    a: 'ˈeɪ', b: 'bˈiː', c: 'sˈiː', d: 'dˈiː', e: 'ˈiː', f: 'ˈɛf', g: 'dʒˈiː', h: 'ˈeɪtʃ', i: 'ˈaɪ', j: 'dʒˈeɪ', k: 'kˈeɪ', l: 'ˈɛl', m: 'ˈɛm', n: 'ˈɛn', o: 'ˈəʊ', p: 'pˈiː',
    q: 'kjˈuː', r: 'ˈɑː', s: 'ˈɛs', t: 'tˈiː', u: 'jˈuː', v: 'vˈiː', w: 'dˈʌbəljˌuː', x: 'ˈɛks', y: 'wˈaɪ', z: 'zˈiː',
};
const spelled = (word: string) => [...word.toLowerCase()].map((letter) => LETTERS[letter] ?? '').join(' ');

const isVowel = (sounds: string) => /^[ˈˌ]?[aeiouɐɑɒɔəɛɜɪʊʌ]/.test(sounds);
/** "father", "more": the r is only heard before a vowel. */
const hasSilentR = (word: string, sounds: string) => /re?$/.test(word) && /[əɔɑɜ]ː?$/.test(sounds);

const plural = (sounds: string) => sounds + (/(s|z|ʃ|ʒ)$/.test(sounds) ? 'ɪz' : /[ptkfθ]$/.test(sounds) ? 's' : 'z');
const past = (sounds: string) => sounds + (/[td]$/.test(sounds) ? 'ɪd' : /[pkfθsʃ]$/.test(sounds) ? 't' : 'd');

/** Each ending, what the word may be without it, and what the ending does to the sounds. */
const ENDINGS: [RegExp, string[], (sounds: string, stem: string) => string][] = [
    [/'s$/, [''], plural],
    [/s'$/, ['s'], (sounds) => sounds],
    [/s'$/, [''], plural],
    [/ies$/, ['y'], plural],
    [/es$/, ['e', ''], plural],
    [/s$/, [''], plural],
    [/ied$/, ['y'], past],
    [/ed$/, ['e', ''], past],
    [/ing$/, ['', 'e'], (sounds, stem) => `${sounds}${hasSilentR(stem, sounds) ? 'ɹ' : ''}ɪŋ`],
    [/ly$/, [''], (sounds) => `${sounds.replace(/əl$/, 'ə')}li`],
    [/ness$/, [''], (sounds) => `${sounds}nəs`],
];

/** A word that the dictionary only has without its ending. */
export function withEnding(word: string, find: EnglishWords['find']): string | undefined {
    for (const [ending, stems, change] of ENDINGS) {
        if (!ending.test(word)) continue;
        const start = word.replace(ending, '');
        if (start.length < 2) continue;
        for (const stem of [...stems.map((end) => start + end), ...(/([bdfgklmnprtvz])\1$/.test(start) ? [start.slice(0, -1)] : [])]) {
            const sounds = find(stem);
            if (sounds) return change(sounds, stem);
        }
    }
    return undefined;
}

function word(written: string, before: string[], after: string, isLast: boolean, dictionary: EnglishWords): string {
    const small = written.toLowerCase();
    if (/^[A-Z]{2,5}$/.test(written) && (!/[AEIOUY]/.test(written) || /^(AI|USA?|UK|EU|USCCB|CCC|RSV|NAB|NABRE|OFM|OP|SJ|TV|AD|BCE?|CE|AM|PM)$/.test(written))) return spelled(written);
    if (written === 'Job') return 'dʒˈəʊb'; // of the Bible, not a task
    if (Object.hasOwn(SMALL, small)) {
        const sounds = SMALL[small];
        return typeof sounds === 'string' ? sounds : sounds[isLast ? 1 : 0];
    }
    if (Object.hasOwn(TWO_WAYS, small)) return TWO_WAYS[small](before, after);
    if (small.length === 1) return spelled(small);
    return dictionary.find(small) ?? withEnding(small, dictionary.find) ?? dictionary.guess(small);
}

/** One piece of text between two marks. */
export function english(text: string, dictionary: EnglishWords): string {
    const written = text.normalize('NFC').replace(/[’‘ʼ]/g, "'").replace(/[^\p{L}\p{M}']+/gu, ' ').split(' ').map((one) => one.replace(/^'+|'+$/g, (quote, at, whole) => (at > 0 && /s'$/.test(whole) ? quote : ''))).filter(Boolean);
    const small = written.map((one) => one.toLowerCase());
    const said: { word: string; sounds: string }[] = [];
    for (let index = 0; index < written.length; index++) {
        const pair = `${small[index]} ${small[index + 1]}`;
        const isPair = Object.hasOwn(TOGETHER, pair) && !(small[index + 1] !== 'the' && small[index + 1] !== 'a' && index + 2 === written.length);
        const plain = written[index].normalize('NFD').replace(/\p{M}/gu, '');
        const sounds = isPair ? TOGETHER[pair] : word(plain, small.slice(Math.max(0, index - 4), index).reverse(), small[index + 1] ?? '', index === written.length - 1, dictionary);
        if (isPair) index++;
        if (sounds) said.push({ word: small[index], sounds });
    }
    return said.map(({ word: one, sounds }, index) => {
        const next = said[index + 1];
        if (!next || !isVowel(next.sounds)) return sounds;
        if (one === 'the') return sounds.replace(/ə$/, 'ɪ');
        if (one === 'to') return 'tʊ';
        return hasSilentR(one, sounds) ? `${sounds}ɹ` : sounds;
    }).join(' ');
}
