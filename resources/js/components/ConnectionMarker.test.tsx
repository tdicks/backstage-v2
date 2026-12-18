import { onlineManager, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '@/lib/test/render';
import { ConnectionMarker, SAVING_DELAY_MS } from './ConnectionMarker';

function Saver({ ms }: { ms: number }) {
    const save = useMutation({ mutationFn: () => new Promise<void>((resolve) => setTimeout(resolve, ms)) });

    return (
        <button type="button" onClick={() => save.mutate()}>
            Save
        </button>
    );
}

function renderMarker(saveMs = 2000) {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <ConnectionMarker />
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

    it('says when there is no signal, and when changes are waiting', async () => {
        renderMarker();

        act(() => onlineManager.setOnline(false));
        expect(screen.getByRole('status')).toHaveTextContent('Offline');

        act(() => screen.getByRole('button', { name: 'Save' }).click());
        await act(() => vi.advanceTimersByTimeAsync(0));
        expect(screen.getByRole('status')).toHaveTextContent("Offline, will save when you're back");
    });
});
