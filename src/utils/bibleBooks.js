/**
 * The 73 books of the Catholic Bible, in their order. The one table of their names.
 * JavaScript, because the server reads it too (api/bible.js).
 */

/**
 * @typedef {object} BibleBook
 * @property {string} id The code of the book, as in public/bible/v1
 * @property {string} en
 * @property {string} es
 * @property {number} chapters
 * @property {string[]} others Abbreviations and other names, in both languages
 */

/** @type {readonly (readonly [id: string, en: string, es: string, chapters: number, others: string])[]} */
const TABLE = [
    ['GEN', 'Genesis', 'Génesis', 50, 'Gen|Gn'],
    ['EXO', 'Exodus', 'Éxodo', 40, 'Ex|Exod|Éx'],
    ['LEV', 'Leviticus', 'Levítico', 27, 'Lev|Lv'],
    ['NUM', 'Numbers', 'Números', 36, 'Num|Nm|Núm'],
    ['DEU', 'Deuteronomy', 'Deuteronomio', 34, 'Deut|Dt'],
    ['JOS', 'Joshua', 'Josué', 24, 'Josh|Jos'],
    ['JDG', 'Judges', 'Jueces', 21, 'Judg|Jgs|Jue'],
    ['RUT', 'Ruth', 'Rut', 4, 'Ru|Rt'],
    ['1SA', '1 Samuel', '1 Samuel', 31, '1 Sam|1 Sm|1 S'],
    ['2SA', '2 Samuel', '2 Samuel', 24, '2 Sam|2 Sm|2 S'],
    ['1KI', '1 Kings', '1 Reyes', 22, '1 Kgs|1 R|1 Re'],
    ['2KI', '2 Kings', '2 Reyes', 25, '2 Kgs|2 R|2 Re'],
    ['1CH', '1 Chronicles', '1 Crónicas', 29, '1 Chr|1 Cr|1 Crón'],
    ['2CH', '2 Chronicles', '2 Crónicas', 36, '2 Chr|2 Cr|2 Crón'],
    ['EZR', 'Ezra', 'Esdras', 10, 'Ezr|Esd'],
    ['NEH', 'Nehemiah', 'Nehemías', 13, 'Neh|Ne'],
    ['TOB', 'Tobit', 'Tobías', 14, 'Tob|Tb'],
    ['JDT', 'Judith', 'Judit', 16, 'Jdt'],
    ['EST', 'Esther', 'Ester', 10, 'Est'],
    ['1MA', '1 Maccabees', '1 Macabeos', 16, '1 Macc|1 Mc|1 Mac'],
    ['2MA', '2 Maccabees', '2 Macabeos', 15, '2 Macc|2 Mc|2 Mac'],
    ['JOB', 'Job', 'Job', 42, 'Jb'],
    ['PSA', 'Psalms', 'Salmos', 150, 'Psalm|Salmo|Ps|Pss|Sal'],
    ['PRO', 'Proverbs', 'Proverbios', 31, 'Prov|Prv|Pr'],
    ['ECC', 'Ecclesiastes', 'Eclesiastés', 12, 'Eccl|Ecc|Qoheleth|Qohélet|Ecl'],
    ['SNG', 'Song of Solomon', 'Cantar de los Cantares', 8, 'Song of Songs|Canticle of Canticles|Song|Sg|Cantares|Cantar|Cant|Ct'],
    ['WIS', 'Wisdom', 'Sabiduría', 19, 'Wis|Sab|Sb'],
    ['SIR', 'Sirach', 'Eclesiástico', 51, 'Ecclesiasticus|Sir|Sirácida|Sirácide|Eclo'],
    ['ISA', 'Isaiah', 'Isaías', 66, 'Isa|Is'],
    ['JER', 'Jeremiah', 'Jeremías', 52, 'Jer|Jr'],
    ['LAM', 'Lamentations', 'Lamentaciones', 5, 'Lam|Lm'],
    ['BAR', 'Baruch', 'Baruc', 6, 'Bar|Ba'],
    ['EZK', 'Ezekiel', 'Ezequiel', 48, 'Ezek|Ez'],
    ['DAN', 'Daniel', 'Daniel', 14, 'Dan|Dn'],
    ['HOS', 'Hosea', 'Oseas', 14, 'Hos|Os'],
    ['JOL', 'Joel', 'Joel', 3, 'Jl'],
    ['AMO', 'Amos', 'Amós', 9, 'Am'],
    ['OBA', 'Obadiah', 'Abdías', 1, 'Obad|Ob|Abd'],
    ['JON', 'Jonah', 'Jonás', 4, 'Jon'],
    ['MIC', 'Micah', 'Miqueas', 7, 'Mic|Mi|Miq'],
    ['NAM', 'Nahum', 'Nahúm', 3, 'Nah|Na'],
    ['HAB', 'Habakkuk', 'Habacuc', 3, 'Hab|Hb'],
    ['ZEP', 'Zephaniah', 'Sofonías', 3, 'Zeph|Zep|Sof|So'],
    ['HAG', 'Haggai', 'Hageo', 2, 'Hag|Hg|Ageo|Ag'],
    ['ZEC', 'Zechariah', 'Zacarías', 14, 'Zech|Zec|Zac|Za'],
    ['MAL', 'Malachi', 'Malaquías', 4, 'Mal|Ml'],
    ['MAT', 'Matthew', 'Mateo', 28, 'Matt|Mt'],
    ['MRK', 'Mark', 'Marcos', 16, 'Mk|Mc'],
    ['LUK', 'Luke', 'Lucas', 24, 'Lk|Lc'],
    ['JHN', 'John', 'Juan', 21, 'Jn'],
    ['ACT', 'Acts', 'Hechos', 28, 'Acts of the Apostles|Hechos de los Apóstoles|Hch|He'],
    ['ROM', 'Romans', 'Romanos', 16, 'Rom|Rm'],
    ['1CO', '1 Corinthians', '1 Corintios', 16, '1 Cor|1 Co'],
    ['2CO', '2 Corinthians', '2 Corintios', 13, '2 Cor|2 Co'],
    ['GAL', 'Galatians', 'Gálatas', 6, 'Gal|Ga|Gál'],
    ['EPH', 'Ephesians', 'Efesios', 6, 'Eph|Ef'],
    ['PHP', 'Philippians', 'Filipenses', 4, 'Phil|Flp|Fil'],
    ['COL', 'Colossians', 'Colosenses', 4, 'Col'],
    ['1TH', '1 Thessalonians', '1 Tesalonicenses', 5, '1 Thess|1 Thes|1 Ts|1 Tes'],
    ['2TH', '2 Thessalonians', '2 Tesalonicenses', 3, '2 Thess|2 Thes|2 Ts|2 Tes'],
    ['1TI', '1 Timothy', '1 Timoteo', 6, '1 Tim|1 Tm|1 Ti'],
    ['2TI', '2 Timothy', '2 Timoteo', 4, '2 Tim|2 Tm|2 Ti'],
    ['TIT', 'Titus', 'Tito', 3, 'Ti|Tt'],
    ['PHM', 'Philemon', 'Filemón', 1, 'Phlm|Phm|Flm'],
    ['HEB', 'Hebrews', 'Hebreos', 13, 'Heb'],
    ['JAS', 'James', 'Santiago', 5, 'Jas|St|Sant'],
    ['1PE', '1 Peter', '1 Pedro', 5, '1 Pet|1 Pt|1 P|1 Pe'],
    ['2PE', '2 Peter', '2 Pedro', 3, '2 Pet|2 Pt|2 P|2 Pe'],
    ['1JN', '1 John', '1 Juan', 5, '1 Jn'],
    ['2JN', '2 John', '2 Juan', 1, '2 Jn'],
    ['3JN', '3 John', '3 Juan', 1, '3 Jn'],
    ['JUD', 'Jude', 'Judas', 1, 'Jds|Jud'],
    ['REV', 'Revelation', 'Apocalipsis', 22, 'Rev|Rv|Apocalypse|Ap|Apoc'],
];

/** @type {readonly BibleBook[]} */
export const BIBLE_BOOKS = TABLE.map(([id, en, es, chapters, others]) => ({ id, en, es, chapters, others: others.split('|') }));

/** English to Spanish. One psalm is a "Salmo", the book is "Salmos". @type {Readonly<Record<string, string>>} */
export const bibleBookNames = Object.fromEntries([...TABLE.map(([, en, es]) => [en, es]), ['Psalm', 'Salmo']]);

/** Capitals and accents make no difference. @param {string} name */
const plain = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const byName = new Map(BIBLE_BOOKS.flatMap((book) => [book.en, book.es, ...book.others].map((name) => [plain(name), book])));

/** By its name in English or Spanish, or an abbreviation. @param {string} name @returns {BibleBook | undefined} */
export const bookNamed = (name) => byName.get(plain(name));

const byId = new Map(BIBLE_BOOKS.map((book) => [book.id, book]));

/** @param {string} id @returns {BibleBook} */
export function bookOf(id) {
    const book = byId.get(id);
    if (!book) throw new Error(`There is no book ${id}`);
    return book;
}
