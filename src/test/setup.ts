import { beforeEach, vi } from 'vitest';
import { createMemoryStorage } from './memoryStorage';

class FakeUtterance {
    lang = '';
    volume = 1;
    rate = 1;
    pitch = 1;
    voice: SpeechSynthesisVoice | null = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    text: string;

    constructor(text: string) {
        this.text = text;
    }
}

/** What a computer usually has. */
const VOICES = [
    { name: 'Test David', lang: 'en-US', localService: true },
    { name: 'Test Zira', lang: 'en-US', localService: true },
    { name: 'Test Helena', lang: 'es-ES', localService: true },
    { name: 'Test Pablo', lang: 'es-ES', localService: true },
];

beforeEach(() => {
    // A fresh, empty store for every test: nothing leaks from one to the next.
    vi.stubGlobal('localStorage', createMemoryStorage());

    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
        speaking: false,
        paused: false,
        pending: false,
        speak: vi.fn(),
        cancel: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => VOICES,
    });

    // Tests never touch the network. A test that needs a reply must mock it.
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input);
        throw new Error(`Blocked network call in a test: ${url}. Mock fetch for this test.`);
    });
});
