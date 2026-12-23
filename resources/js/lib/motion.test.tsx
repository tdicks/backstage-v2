import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { ParsedLocation } from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@testing-library/user-event';
import { Arrives, pageTransitionTypes, SettledAfterFirstShow, waitBriefly } from './motion';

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
