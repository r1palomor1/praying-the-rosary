import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';
import { EmptyState } from './EmptyState';
import { ProgressRing } from './ProgressRing';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { Skeleton } from './Skeleton';
import { Toggle } from './Toggle';

let root: Root;
let page: HTMLDivElement;
const show = (content: ReactNode) => act(async () => root.render(content));
const dialogs = () => [...page.querySelectorAll<HTMLDialogElement>('dialog')];
const press = (key: string, element: Element) => act(async () => { element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    page = document.body.appendChild(document.createElement('div'));
    root = createRoot(page);
});
afterEach(async () => {
    await act(async () => root.unmount());
    page.remove();
});

describe('a window', () => {
    // The browser of these tests has no showModal(), like Safari before 15.4. e2e/windows.spec.ts has the real one.
    it('opens without showModal, has a name, and closes with Escape', async () => {
        const onClose = vi.fn();
        await show(<Dialog title="A name" closeLabel="Close" onClose={onClose}>Words</Dialog>);
        const [dialog] = dialogs();
        expect(dialog.hasAttribute('open')).toBe(true);
        expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('A name');
        expect(dialog.contains(document.activeElement)).toBe(true);
        await press('Escape', document.activeElement!);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('stays open while it is busy', async () => {
        const onClose = vi.fn();
        await show(<Dialog title="A name" closeLabel="Close" onClose={onClose} isBusy>Words</Dialog>);
        await press('Escape', document.activeElement!);
        expect(onClose).not.toHaveBeenCalled();
        expect(dialogs()[0].querySelector<HTMLButtonElement>('[aria-label="Close"]')?.disabled).toBe(true);
    });

    it('lets the page scroll again only when the last one is closed, and gives the focus back', async () => {
        const opener = page.parentElement!.appendChild(document.createElement('button'));
        opener.focus();
        const first = <Sheet key="1" title="First" closeLabel="Close" onClose={() => {}}>One</Sheet>;
        await show([first]);
        await show([first, <Dialog key="2" title="Second" closeLabel="Close" onClose={() => {}}>Two</Dialog>]);
        expect(dialogs()).toHaveLength(2);
        expect(document.documentElement.style.overflow).toBe('hidden');
        await show([first]);
        expect(document.documentElement.style.overflow).toBe('hidden');
        await show([]);
        expect(document.documentElement.style.overflow).toBe('');
        expect(document.activeElement).toBe(opener);
        opener.remove();
    });
});

describe('the small parts', () => {
    it('draws a ring from empty to full, and never past it', async () => {
        const rest = async (value: number) => {
            await show(<ProgressRing value={value} label="Day 42 of 365" />);
            const done = page.querySelector('.ui-ring-done');
            return done && Number(done.getAttribute('stroke-dashoffset')) / Number(done.getAttribute('stroke-dasharray'));
        };
        expect(await rest(0)).toBeNull();
        expect(await rest(Number.NaN)).toBeNull();
        expect(await rest(0.25)).toBeCloseTo(0.75);
        expect(await rest(1)).toBe(0);
        expect(await rest(7)).toBe(0);
        expect(page.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Day 42 of 365');
    });

    it('says which choice is on', async () => {
        const onChange = vi.fn();
        await show(<SegmentedControl<string> label="View" value="a" options={[{ value: 'a', name: 'One' }, { value: 'b', name: 'Two' }]} onChange={onChange} />);
        const buttons = [...page.querySelectorAll('button')];
        expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
        await act(async () => buttons[1].click());
        expect(onChange).toHaveBeenCalledWith('b');
    });

    it('is a switch, not a tick box', async () => {
        const onChange = vi.fn();
        await show(<Toggle label="Keep screen on" checked={false} onChange={onChange} />);
        const toggle = page.querySelector<HTMLInputElement>('[role="switch"]')!;
        await act(async () => toggle.click());
        expect(onChange).toHaveBeenCalledWith(true);
    });

    it('says that something is loading, or that there is nothing yet', async () => {
        await show(<><Skeleton label="Loading" lines={2} /><EmptyState>Nothing yet</EmptyState></>);
        expect(page.querySelector('[role="status"]')?.textContent).toBe('Loading');
        expect(page.querySelectorAll('.ui-skeleton-line')).toHaveLength(2);
        expect(page.querySelector('.ui-empty')?.textContent).toBe('Nothing yet');
    });
});
