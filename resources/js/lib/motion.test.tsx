import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { ParsedLocation } from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@testing-library/user-event';
import { Arrives, pageTransitionTypes, SettledAfterFirstShow, useSlideIntoPlace, waitBriefly } from './motion';

const at = (pathname: string) => ({ pathname }) as ParsedLocation;

describe('pageTransitionTypes', () => {
    it('slides deeper into a jam and back out, and crossfades between tabs', () => {
        expect(pageTransitionTypes({ fromLocation: at('/jams'), toLocation: at('/jams/4'), pathChanged: true })).toEqual(['deeper']);
        expect(pageTransitionTypes({ fromLocation: at('/jams/4'), toLocation: at('/jams'), pathChanged: true })).toEqual(['back']);
        expect(pageTransitionTypes({ fromLocation: at('/'), toLocation: at('/jams'), pathChanged: true })).toEqual(['across']);
        expect(pageTransitionTypes({ fromLocation: at('/'), toLocation: at('/jams/4'), pathChanged: true })).toEqual(['deeper']);
    });

    it("doesn't move for the first page or a search change", () => {
        expect(pageTransitionTypes({ toLocation: at('/jams'), pathChanged: true })).toBe(false);
        expect(pageTransitionTypes({ fromLocation: at('/jams'), toLocation: at('/jams'), pathChanged: false })).toBe(false);
    });
});

function Sheet() {
    const [notes, setNotes] = useState(['Bass']);

    return (
        <SettledAfterFirstShow>
            {notes.map((note) => (
                <Arrives key={note}>
                    <span>{note}</span>
                </Arrives>
            ))}
            <button type="button" onClick={() => setNotes([...notes, 'Drums'])}>
                Add
            </button>
        </SettledAfterFirstShow>
    );
}

describe('Arrives', () => {
    it('eases in only what appears after the page has shown', async () => {
        render(<Sheet />);

        expect(screen.getByText('Bass').parentElement).not.toHaveClass('arrive');

        await userEvent.click(screen.getByRole('button', { name: 'Add' }));

        expect(screen.getByText('Drums').parentElement).toHaveClass('arrive');
    });

    it('never eases in outside a page that settles', () => {
        render(
            <Arrives>
                <span>Keys</span>
            </Arrives>,
        );

        expect(screen.getByText('Keys').parentElement).not.toHaveClass('arrive');
    });
});

describe('waitBriefly', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('finishes as soon as a quick load does', async () => {
        await expect(waitBriefly(Promise.resolve('songs'))).resolves.toBeUndefined();
    });

    it('stops waiting after 300ms for a slow load, and never fails', async () => {
        vi.useFakeTimers();
        let isDone = false;
        void waitBriefly(new Promise(() => {})).then(() => (isDone = true));

        await vi.advanceTimersByTimeAsync(299);
        expect(isDone).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(isDone).toBe(true);
        await expect(waitBriefly(Promise.reject(new Error('offline')))).resolves.toBeUndefined();
    });
});

function Order({ initial }: { initial: string[] }) {
    const [order, setOrder] = useState(initial);
    const [moved, setMoved] = useState<string | null>(null);
    const slideRef = useSlideIntoPlace(order, moved);

    return (
        <>
            <ol>
                {order.map((name) => (
                    <li key={name} ref={slideRef(name)}>
                        {name}
                    </li>
                ))}
            </ol>
            <button
                type="button"
                onClick={() => {
                    setMoved('Bass');
                    setOrder([...order].reverse());
                }}
            >
                Swap
            </button>
        </>
    );
}

describe('useSlideIntoPlace', () => {
    afterEach(() => vi.restoreAllMocks());

    it('slides each row from where it was, and makes the one moved glow', async () => {
        // Rows are 40px apart in the order they're in the list.
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            const index = Array.from(this.parentElement?.children ?? []).indexOf(this);

            return { top: index * 40 } as DOMRect;
        });
        const animate = vi.fn();
        HTMLElement.prototype.animate = animate;
        render(<Order initial={['Bass', 'Drums']} />);
        expect(animate).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole('button', { name: 'Swap' }));

        const slides = animate.mock.calls.map(([frames]) => (frames as Keyframe[])[0]?.transform).filter(Boolean);
        expect(slides.sort()).toEqual(['translateY(-40px)', 'translateY(40px)']);
        expect(animate.mock.calls.filter(([frames]) => (frames as Keyframe[])[0]?.backgroundColor)).toHaveLength(1);
        delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    });
});
