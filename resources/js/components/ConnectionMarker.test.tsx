import { onlineManager, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '@/lib/test/render';
import { ConnectionMarker, SAVING_DELAY_MS, STILL_SAVING_MS } from './ConnectionMarker';

function Saver({ ms }: { ms: number }) {
    const save = useMutation({ mutationFn: () => new Promise<void>((resolve) => setTimeout(resolve, ms)) });

    return (
        <button type="button" onClick={() => save.mutate()}>
            Save
        </button>
    );
}

function renderMarker(saveMs = 2000, floating = false) {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <ConnectionMarker floating={floating} />
            <Saver ms={saveMs} />
        </QueryClientProvider>,
    );
}

describe('ConnectionMarker', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        act(() => onlineManager.setOnline(true));
        vi.useRealTimers();
    });

    it('says nothing when all is well', () => {
        renderMarker();

        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('stays quiet for quick saves', async () => {
        renderMarker(100);

        act(() => screen.getByRole('button', { name: 'Save' }).click());
        await act(() => vi.advanceTimersByTimeAsync(150));

        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('says Saving when a save is slow, then goes quiet', async () => {
        renderMarker(2000);

        act(() => screen.getByRole('button', { name: 'Save' }).click());
        await act(() => vi.advanceTimersByTimeAsync(SAVING_DELAY_MS));
        expect(screen.getByRole('status')).toHaveTextContent('Saving…');

        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('says the signal is slow when a save is still going after a while (agreed 2026-12-29)', async () => {
        renderMarker(STILL_SAVING_MS + 5000);

        act(() => screen.getByRole('button', { name: 'Save' }).click());
        await act(() => vi.advanceTimersByTimeAsync(STILL_SAVING_MS - 1));
        expect(screen.getByRole('status')).toHaveTextContent('Saving…');

        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(screen.getByRole('status')).toHaveTextContent('Still saving · slow signal');

        await act(() => vi.advanceTimersByTimeAsync(5001));
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('says when there is no signal, and when changes are waiting', async () => {
        renderMarker();

        act(() => onlineManager.setOnline(false));
        expect(screen.getByRole('status')).toHaveTextContent('Offline');

        act(() => screen.getByRole('button', { name: 'Save' }).click());
        await act(() => vi.advanceTimersByTimeAsync(0));
        expect(screen.getByRole('status')).toHaveTextContent("Offline, will save when you're back");
    });

    it('floats as a chip on phones, taking no room until there is no signal', () => {
        renderMarker(2000, true);

        expect(screen.getByRole('status')).toBeEmptyDOMElement();
        expect(screen.getByRole('status')).not.toHaveClass('min-h-5');

        act(() => onlineManager.setOnline(false));
        expect(screen.getByText('Offline')).toHaveClass('rounded-full');
    });
});
