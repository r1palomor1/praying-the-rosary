/**
 * Fair use: a few questions in a row for everyone, and none for a program that never stops.
 *
 * It counts in the memory of the server. A new instance of the server starts at zero, and two instances do not know of
 * each other. So this is a courtesy and no wall: the real limit are the free answers of the services, and they stop
 * when they are used up. They never send a bill.
 */
import { createHash, randomBytes } from 'node:crypto';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Translations are short of thought and come several at a time, so they have a limit of their own. */
const LIMITS = {
    ask: [{ count: 10, ms: 5 * MINUTE_MS }, { count: 60, ms: DAY_MS }],
    translate: [{ count: 20, ms: 5 * MINUTE_MS }, { count: 100, ms: DAY_MS }],
};
const MOST_ADDRESSES = 5_000;

/** Nobody can get an address back out of what is kept here. It changes with every start, and is never written to the log. */
const SALT = randomBytes(16);
const nameOf = (address, kind) => createHash('sha256').update(SALT).update(`${kind} ${address}`).digest('base64');

/** When each one asked, in the last day. */
let requests = new Map();
export const forgetRequests = () => requests.clear();

/** Counts a question. Gives `{ allowed: true }`, or how many seconds to wait. What is refused is not counted. */
export function allowRequest(address, kind = 'ask') {
    const now = Date.now();
    if (requests.size > MOST_ADDRESSES) requests = new Map([...requests].filter(([, times]) => now - times.at(-1) < DAY_MS).slice(-MOST_ADDRESSES / 2));

    const name = nameOf(address, kind);
    const times = (requests.get(name) ?? []).filter((time) => now - time < DAY_MS);
    const waits = LIMITS[kind].map(({ count, ms }) => (times.length < count ? 0 : times.at(-count) + ms - now));
    const wait = Math.max(...waits);
    if (wait > 0) return { allowed: false, retryAfter: Math.ceil(wait / 1000) };
    requests.set(name, [...times, now]);
    return { allowed: true };
}

/** The address of a request at Vercel. Vercel writes this header itself, so nobody can send an invented one. */
export const addressOf = (req) => String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
