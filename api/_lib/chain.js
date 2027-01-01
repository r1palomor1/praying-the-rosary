/**
 * Several sources for the same thing: when one fails, the next one is asked.
 *
 * A provider is `{ id, timeoutMs, supports(input), load(input, { signal }), validate(data, input) }`.
 * `load` fails with a SourceError. `validate` gives the reason why the data cannot be used, or nothing.
 */
import { reasonOf, SourceError } from './http.js';

const HEAD_START_MS = 2500;
const FAILURES_BEFORE_REST = 3;
const REST_MS = 10 * 60_000;
/** It answered, but has nothing for this day. That is no reason to rest: it may have the day the next person asks for. */
const HAS_NOT_THIS_DAY = ['wrong_date', 'http_404'];

/** How often each one failed in a row. In memory only: a new server instance starts without it. */
const failures = new Map();
export const forgetFailures = () => failures.clear();

function remember(id, isGood) {
    if (isGood) failures.delete(id);
    else failures.set(id, { count: (failures.get(id)?.count ?? 0) + 1, last: Date.now() });
}

const isResting = ({ id }) => {
    const known = failures.get(id);
    return known !== undefined && known.count >= FAILURES_BEFORE_REST && Date.now() - known.last < REST_MS;
};

/** Asks one provider within its limit. Never fails: `outcome` is ok, or the reason. */
export async function askProvider(provider, input, signal) {
    const started = Date.now();
    const stop = new AbortController();
    const end = () => stop.abort();
    signal?.addEventListener('abort', end);
    let timer;
    const limit = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new SourceError('timeout')), provider.timeoutMs);
    });
    const result = (outcome, more) => ({ id: provider.id, outcome, ms: Date.now() - started, ...more });
    try {
        const data = await Promise.race([provider.load(input, { signal: stop.signal }), limit]);
        const reason = provider.validate(data, input);
        return reason ? result(reason) : result('ok', { data });
    } catch (error) {
        return result(reasonOf(error));
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', end);
        end();
    }
}

/**
 * Gives `{ data, source, tried }` of the first provider with a usable answer. The next one starts when
 * the last one failed, or has not answered after its head start. When none helps, the error has `tried`.
 */
export function runChain(providers, input, { budgetMs = 8000, headStartMs = HEAD_START_MS } = {}) {
    const able = providers.filter((provider) => provider.supports(input));
    const rested = able.filter((provider) => !isResting(provider));
    // When all of them rest there is nobody else to ask, and someone is waiting for an answer
    const waiting = rested.length > 0 ? [...rested] : [...able];
    const tried = waiting.length === able.length ? [] : able.filter(isResting).map(({ id }) => ({ id, outcome: 'resting', ms: 0 }));

    return new Promise((resolve, reject) => {
        const stop = new AbortController();
        const running = new Map();
        let headStart;
        let isOver = false;

        const finish = (end) => {
            isOver = true;
            clearTimeout(headStart);
            clearTimeout(budget);
            for (const attempt of running.values()) attempt.ms = Date.now() - attempt.ms;
            stop.abort();
            end();
        };
        const giveUp = () => finish(() => reject(Object.assign(new SourceError('all_failed'), { tried })));

        const startNext = () => {
            clearTimeout(headStart);
            const provider = waiting.shift();
            if (!provider) {
                if (running.size === 0) giveUp();
                return;
            }
            // `ms` holds the start until it is over
            const attempt = { id: provider.id, outcome: 'unfinished', ms: Date.now() };
            tried.push(attempt);
            running.set(provider.id, attempt);
            headStart = setTimeout(startNext, headStartMs);

            askProvider(provider, input, stop.signal).then(({ outcome, ms, data }) => {
                if (isOver) return; // Another one was faster. That is no failure.
                running.delete(provider.id);
                Object.assign(attempt, { outcome, ms });
                remember(provider.id, outcome === 'ok' || HAS_NOT_THIS_DAY.includes(outcome));
                if (outcome === 'ok') finish(() => resolve({ data, source: provider.id, tried }));
                else startNext();
            });
        };

        const budget = setTimeout(giveUp, budgetMs);
        startNext();
    });
}
