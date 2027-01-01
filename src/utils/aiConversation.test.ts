import { expect, it } from 'vitest';
import { lastTurns, spokenParagraphs } from './aiConversation';

const user = (content: string) => ({ id: content, role: 'user' as const, content });
const ai = (content: string, more = {}) => ({ id: content, role: 'ai' as const, content, ...more });

it('the last three questions with their answers go along, without the greeting', () => {
    const messages = [{ ...ai('What would you like to ask?'), id: 'greeting' }, ...[1, 2, 3, 4].flatMap((n) => [user(`Question ${n}`), ai(`Answer ${n}`)])];
    expect(lastTurns(messages).map(({ content }) => content)).toEqual(['Question 2', 'Answer 2', 'Question 3', 'Answer 3', 'Question 4', 'Answer 4']);
    expect(Object.keys(lastTurns(messages)[0])).toEqual(['role', 'content']);
});

it('a question that got no answer does not go along, and neither does the sorry', () => {
    expect(lastTurns([user('Lost'), ai('Sorry', { isError: true }), user('Who is Joseph?'), ai('The husband of Mary.')]).map(({ content }) => content)).toEqual(['Who is Joseph?', 'The husband of Mary.']);
    expect(lastTurns([user('Lost'), ai('Sorry', { isError: true })])).toEqual([]);
});

it('a question of someone in danger never goes along, and the text that was shown for it neither', () => {
    const talk = [user('In danger'), ai('Help', { help: 'person' }), user('Who is Joseph?'), ai('Help', { help: 'topic' }), ai('The husband of Mary.')];
    expect(lastTurns(talk).map(({ content }) => content)).toEqual(['Who is Joseph?', 'The husband of Mary.']);
});

it('a long answer is shortened, because only the thread is needed', () => {
    expect(lastTurns([user('a'), ai('x'.repeat(5000))])[1].content).toHaveLength(1200);
});

it('the voice reads one paragraph after the other, and whole names: "St. Paul" is not two sentences', () => {
    const answer = 'St. Paul writes of hope (Romans 8:24).\n\n**Three** steps:\n- Pray\n- Wait\n\n“Hope does not disappoint” – read Romans 5:5–6!';
    expect(spokenParagraphs(answer, 'en')).toEqual(['St. Paul writes of hope.', 'Three steps:', 'Pray', 'Wait', 'Hope does not disappoint, read Romans 5:5 to 6!']);
    expect(spokenParagraphs('***\n\nAmén.', 'es')).toEqual(['Amén.']);
});
