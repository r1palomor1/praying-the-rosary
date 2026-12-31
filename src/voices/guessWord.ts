/**
 * How an English word is probably spoken that is in no dictionary, for example a rare name.
 * A very small network looks at each letter and the letters around it. It learned that from the
 * dictionary and from the names in scripts/voices/names.en.txt; see scripts/voices/README.md.
 */
export interface Guesser {
    letters: string;
    /** What a letter can sound like. */
    answers: string[];
    width: number;
    /** So many letters are looked at together, in each of the layers. */
    reach: number;
    layers: number;
    /** Each row of the numbers is written with a step size of its own. */
    steps: number[];
    /** One byte for each number, as base64. */
    numbers: string;
}

const MARGIN = 2;

export function createGuesser({ letters, answers, width, reach, layers, steps, numbers }: Guesser): (word: string) => string {
    const bytes = Uint8Array.from(atob(numbers), (letter) => letter.charCodeAt(0));
    const signed = new Int8Array(bytes.buffer);
    let at = 0;
    let row = 0;
    const take = (rows: number, length: number): Float32Array => {
        const from = at;
        const first = row;
        at += rows * length;
        row += rows;
        return Float32Array.from(signed.subarray(from, at), (number, index) => number * steps[first + Math.floor(index / length)]);
    };
    const embedding = take(letters.length, width);
    const convolutions = Array.from({ length: layers }, () => ({ weights: take(width, width * reach), added: take(1, width) }));
    const last = { weights: take(answers.length, width), added: take(1, answers.length) };
    const isStrong = answers.map((answer) => answer.includes('ˈ'));

    return (word) => {
        const places = [...word.toLowerCase()].map((letter) => letters.indexOf(letter)).filter((place) => place > 0);
        const length = places.length + 2 * MARGIN;
        // What is known about each letter, `width` numbers for each
        let known = new Float32Array(length * width);
        for (let place = 0; place < length; place++) {
            const letter = places[place - MARGIN] ?? 0;
            known.set(embedding.subarray(letter * width, (letter + 1) * width), place * width);
        }
        for (const { weights, added } of convolutions) {
            const next = Float32Array.from(known);
            for (let place = 0; place < length; place++) {
                for (let out = 0; out < width; out++) {
                    let sum = added[out];
                    for (let near = 0; near < reach; near++) {
                        const from = place + near - (reach >> 1);
                        if (from < 0 || from >= length) continue;
                        const weight = (out * reach + near) * width;
                        for (let into = 0; into < width; into++) sum += weights[weight + into] * known[from * width + into];
                    }
                    if (sum > 0) next[place * width + out] += sum;
                }
            }
            known = next;
        }

        // Exactly one letter carries the stress: the one where that costs least
        const best = places.map((_, index) => {
            const from = (index + MARGIN) * width;
            const top = { strong: -Infinity, strongAnswer: 0, weak: -Infinity, weakAnswer: 0 };
            for (let answer = 0; answer < answers.length; answer++) {
                let sum = last.added[answer];
                for (let into = 0; into < width; into++) sum += last.weights[answer * width + into] * known[from + into];
                if (isStrong[answer] && sum > top.strong) [top.strong, top.strongAnswer] = [sum, answer];
                if (!isStrong[answer] && sum > top.weak) [top.weak, top.weakAnswer] = [sum, answer];
            }
            return top;
        });
        const gains = best.map(({ strong, weak }) => strong - weak);
        const stressed = gains.indexOf(Math.max(...gains));
        return best
            .map(({ strongAnswer, weakAnswer }, index) => answers[index === stressed ? strongAnswer : weakAnswer])
            .join('')
            .replace(/([bdfhklmnpstvwzðŋɡɹʃʒθ])\1+/g, '$1')
            .replace(/([dt])([nl])$/, '$1ə$2');
    };
}
