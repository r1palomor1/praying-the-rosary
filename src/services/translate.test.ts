import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { translateTexts } from './translate';

const answerWith = (reply: () => Response) => {
    const fetch = vi.fn(async (...asked: [string, RequestInit]) => { void asked; return reply(); });
    vi.stubGlobal('fetch', fetch);
    return fetch;
};
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('asks once for all texts', async () => {
    const fetch = answerWith(() => Response.json({ translated: ['Uno', 'Dos'] }));
    expect(await translateTexts(['One', 'Two'], 'en', 'es')).toEqual(['Uno', 'Dos']);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ texts: ['One', 'Two'], from: 'en', to: 'es' });
});

it.each([
    ['a failure', () => new Response('{}', { status: 502 })],
    ['an answer without texts', () => Response.json({})],
    ['a text that is missing', () => Response.json({ translated: ['Uno'] })],
    ['an empty text', () => Response.json({ translated: ['Uno', ' '] })],
])('%s: nothing is saved in place of a translation', async (_, reply) => {
    answerWith(reply);
    expect(await translateTexts(['One', 'Two'], 'en', 'es')).toBeNull();
});
