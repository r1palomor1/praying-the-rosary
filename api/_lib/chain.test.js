// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askProvider, forgetFailures, runChain } from './chain.js';
import { SourceError } from './http.js';

const later = (ms, value) => new Promise((resolve) => setTimeout(resolve, ms, value));
const provider = (id, load, more = {}) => ({ id, timeoutMs: 5000, supports: () => true, load: vi.fn(load), validate: (data) => (data === 'good' ? null : 'empty'), ...more });
const good = (id, ms = 10) => provider(id, () => later(ms, 'good'));
const broken = (id, reason = 'http_403') => provider(id, async () => { throw new SourceError(reason); });
/** The clock runs on until the chain has decided. */
const settle = async (asked) => {
    const result = asked.then((value) => value, (error) => error);
    await vi.runAllTimersAsync();
    return result;
};
const outcomes = ({ tried }) => tried.map(({ id, outcome }) => `${id}: ${outcome}`);

beforeEach(() => { vi.useFakeTimers(); forgetFailures(); });
afterEach(() => vi.useRealTimers());

describe('runChain', () => {
    it('takes the first one, and does not ask the others', async () => {
        const second = good('b');
        const result = await settle(runChain([good('a'), second], 'question'));
        expect(result).toEqual({ data: 'good', source: 'a', tried: [{ id: 'a', outcome: 'ok', ms: 10 }] });
        expect(second.load).not.toHaveBeenCalled();
    });

    it('goes on at once after a failure', async () => {
        const result = await settle(runChain([broken('a'), good('b')], 'question'));
        expect([result.source, outcomes(result)]).toEqual(['b', ['a: http_403', 'b: ok']]);
    });

    it('goes on after an answer that cannot be used', async () => {
        const result = await settle(runChain([provider('a', async () => 'nothing'), good('b')], 'question'));
        expect([result.source, outcomes(result)]).toEqual(['b', ['a: empty', 'b: ok']]);
    });

    it('asks the second one after 2.5 seconds, and takes whichever is ready first', async () => {
        const slow = good('slow', 4000);
        const result = await settle(runChain([slow, good('b', 100)], 'question'));
        expect([result.source, outcomes(result)]).toEqual(['b', ['slow: unfinished', 'b: ok']]);
        expect(slow.load.mock.calls[0][1].signal.aborted).toBe(true);

        forgetFailures();
        const first = await settle(runChain([good('slow', 3000), good('b', 2000)], 'question'));
        expect(first.source).toBe('slow');
    });

    it('stops one that takes longer than its own limit', async () => {
        const result = await settle(runChain([provider('a', () => new Promise(() => {}), { timeoutMs: 1000 }), good('b')], 'question'));
        expect([result.source, outcomes(result)]).toEqual(['b', ['a: timeout', 'b: ok']]);
    });

    it('leaves out one that cannot answer this question', async () => {
        const other = good('a');
        other.supports = (input) => input !== 'question';
        expect((await settle(runChain([other, good('b')], 'question'))).source).toBe('b');
        expect(other.load).not.toHaveBeenCalled();
    });

    it('says what was tried when all fail', async () => {
        const error = await settle(runChain([broken('a'), broken('b', 'timeout')], 'question'));
        expect(error).toBeInstanceOf(Error);
        expect(outcomes(error)).toEqual(['a: http_403', 'b: timeout']);
        expect(await settle(runChain([], 'question'))).toBeInstanceOf(Error);
    });

    it('stops at the end of its time', async () => {
        const never = (id) => provider(id, () => new Promise(() => {}), { timeoutMs: 60_000 });
        const started = Date.now();
        let ended;
        const asked = runChain([never('a'), never('b')], 'question', { budgetMs: 8000 }).finally(() => { ended = Date.now(); });
        expect(outcomes(await settle(asked))).toEqual(['a: unfinished', 'b: unfinished']);
        expect(ended - started).toBe(8000);
    });

    it('leaves one alone for 10 minutes after 3 failures in a row', async () => {
        const down = broken('a');
        for (let i = 0; i < 3; i++) await settle(runChain([down, good('b')], 'question'));
        const result = await settle(runChain([down, good('b')], 'question'));
        expect(down.load).toHaveBeenCalledTimes(3);
        expect(outcomes(result)).toEqual(['a: resting', 'b: ok']);

        vi.advanceTimersByTime(10 * 60_000);
        await settle(runChain([down, good('b')], 'question'));
        expect(down.load).toHaveBeenCalledTimes(4);
    });

    it('starts counting again after a success', async () => {
        let isDown = true;
        const shaky = provider('a', async () => { if (isDown) throw new SourceError('http_500'); return 'good'; });
        const ask = () => settle(runChain([shaky, good('b')], 'question'));
        await ask(); await ask();
        isDown = false; await ask();
        isDown = true; await ask(); await ask();
        expect(outcomes(await ask())).toEqual(['a: http_500', 'b: ok']);
    });

    it('being slower than another one is not a failure', async () => {
        const slow = good('slow', 4000);
        for (let i = 0; i < 4; i++) await settle(runChain([slow, good('b', 100)], 'question'));
        expect(slow.load).toHaveBeenCalledTimes(4);
    });

    it('asks again when there is nobody else', async () => {
        const only = broken('a');
        for (let i = 0; i < 4; i++) await settle(runChain([only], 'question'));
        expect(only.load).toHaveBeenCalledTimes(4);
    });
});

describe('askProvider', () => {
    it('never fails: it says what happened, and how long it took', async () => {
        expect(await settle(askProvider(good('a', 30), 'question'))).toEqual({ id: 'a', outcome: 'ok', ms: 30, data: 'good' });
        expect(await settle(askProvider(broken('b'), 'question'))).toEqual({ id: 'b', outcome: 'http_403', ms: 0 });
    });
});
