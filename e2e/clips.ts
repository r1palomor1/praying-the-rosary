/** For the tests of the recorded prayers: which recordings there are, and which of them are played. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { Language } from '../src/types';

export interface Clip { text: string; role: string; seconds: number }
export const clips = (language: Language) => {
    const list = (JSON.parse(readFileSync(new URL(`../public/audio/v1/${language}/manifest.json`, import.meta.url), 'utf8')) as { clips: Record<string, [string, number]> }).clips;
    return new Map(Object.entries(list).map(([key, [id, seconds]]): [string, Clip] => [id, { role: key.split('|')[0], text: key.split('|')[1], seconds }]));
};

export interface Listening {
    heardClips: { id: string; speed: number; at: number }[];
    elements: HTMLMediaElement[];
    /** Recordings that were asked for and have not arrived yet. */
    loading: () => number;
    clipsNow: () => string[];
    endClip: () => void;
}

/** Writes down which recordings are played. `quick`: each one ends at once; `by hand`: when the test says so. Both are without sound. */
export function listenToClips(how: string) {
    const idOf = new Map<string, string>();
    const elements = new Set<HTMLMediaElement>();
    const heardClips: Listening['heardClips'] = [];
    const active = new Set<HTMLMediaElement>();
    let loading = 0;
    // Those that were kept on the device before are not among them
    const arriving = new WeakSet<Response>();
    const activeClips = () => [...active].filter(({ src }) => idOf.has(src));
    Object.defineProperties(window, {
        heardClips: { value: heardClips },
        elements: { get: () => [...elements] },
        loading: { value: () => loading },
        clipsNow: { value: () => activeClips().map(({ src }) => idOf.get(src)) },
        endClip: {
            value: () => {
                const [clip] = activeClips();
                active.delete(clip);
                clip?.dispatchEvent(new Event('ended'));
            },
        },
    });
    const { fetch } = window;
    window.fetch = async (...request) => {
        if (!String(request[0]).endsWith('.m4a')) return fetch(...request);
        loading++;
        try {
            const response = await fetch(...request);
            arriving.add(response);
            return response;
        } catch (error) {
            loading--;
            throw error;
        }
    };
    const { blob } = Response.prototype;
    Response.prototype.blob = async function () {
        const id = /(\w+)\.m4a$/.exec(this.url)?.[1];
        try {
            return Object.assign(await blob.call(this), { id });
        } finally {
            if (arriving.delete(this)) loading--;
        }
    };
    const { createObjectURL } = URL;
    URL.createObjectURL = (sound: Blob & { id?: string }) => {
        const address = createObjectURL.call(URL, sound);
        if (sound.id) idOf.set(address, sound.id);
        return address;
    };
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
        elements.add(this);
        const id = idOf.get(this.src);
        if (id) heardClips.push({ id, speed: this.playbackRate, at: performance.now() });
        if (how === 'with sound') return play.call(this);
        active.add(this);
        if (how === 'quick' && id) {
            setTimeout(() => {
                active.delete(this);
                this.dispatchEvent(new Event('ended'));
            }, 2);
        }
        return Promise.resolve();
    };
    // Both stop what is played
    const { pause, load } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.pause = function () {
        active.delete(this);
        pause.call(this);
    };
    HTMLMediaElement.prototype.load = function () {
        active.delete(this);
        load.call(this);
    };
}

/**
 * The clock of the test is much faster than the internet. The app waits only a few seconds of that clock for
 * a recording, so let this time pass when none is on its way.
 */
export const letTimePass = async (page: Page, milliseconds: number) => {
    await page.waitForFunction(() => (window as unknown as Listening).loading() === 0, null, { polling: 5 });
    await page.clock.runFor(milliseconds);
};

export const heard = (page: Page) => page.evaluate(() => [...(window as unknown as Listening).heardClips]);

/** What is said now by the recordings, when they end by hand. */
export const clipNow = async (page: Page, language: Language) => {
    const now = await page.evaluate(() => (window as unknown as Listening).clipsNow());
    expect(now.length, 'recordings at the same time').toBeLessThanOrEqual(1);
    return now.length ? clips(language).get(now[0])?.text ?? 'another language' : null;
};
/** It ends, and the next one begins after a short silence. */
export const finishClip = async (page: Page) => {
    await page.evaluate(() => (window as unknown as Listening).endClip());
    await page.clock.runFor(800);
};
