/**
 * What the AI gets to read stands between signs, such as <<<BIBLE and BIBLE>>> (api/_lib/prompts.js). Sometimes a model
 * writes them down too. JavaScript, because the server uses it as well.
 */
const NAME = '(?:BIBLE|NOTES|BIBLIA|NOTAS)';
const OPENING = `(?:<{2,}[ \\t]*${NAME}\\b|<{3,})`;
const SIGN = `(?:${OPENING}|\\b${NAME}[ \\t]*>{2,}|>{3,})`;

const LINE_BEFORE_A_PASSAGE = new RegExp(`^[ \\t]*${OPENING}[ \\t]*\\n`, 'gm');
const LINE = new RegExp(`^[ \\t]*${SIGN}[ \\t]*$`, 'gm');
const AT_THE_BEGINNING = new RegExp(`^[ \\t]*${SIGN}[ \\t]*`, 'gm');
const BEFORE_A_STOP = new RegExp(`[ \\t]*${SIGN}[ \\t]*(?=[.,;:!?)]|$)`, 'gm');
const IN_A_LINE = new RegExp(`[ \\t]*${SIGN}[ \\t]*`, 'g');

/**
 * The text without them. What follows a passage begins a new paragraph. A text that has no signs comes back as it is.
 * @param {string} text
 */
export function withoutSigns(text) {
    const clean = text.replace(LINE_BEFORE_A_PASSAGE, '').replace(LINE, '').replace(AT_THE_BEGINNING, '\n').replace(BEFORE_A_STOP, '').replace(IN_A_LINE, ' ');
    return clean === text ? text : clean.replace(/\n{3,}/g, '\n\n').trim();
}
