import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNDO_TIMEOUT_MS, UndoProvider, useUndo } from './UndoToast';

function RubOut({ onUndo }: { onUndo: () => void }) {
    const { offerUndo } = useUndo();

    return (
        <button type="button" onClick={() => offerUndo({ message: 'Took your name off Valerie', onUndo })}>
            Take name off
        </button>
    );
}

function GotThereFirst() {
    const { tell } = useUndo();

    return (
        <button type="button" onClick={() => tell('Sam got there first.')}>
            Sign up
        </button>
    );
}

describe('UndoToast', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('offers to undo and puts things back', async () => {
        const onUndo = vi.fn();
        render(
            <UndoProvider>
                <RubOut onUndo={onUndo} />
            </UndoProvider>,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Take name off' }));
        expect(screen.getByRole('status')).toHaveTextContent('Took your name off Valerie');

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(onUndo).toHaveBeenCalledOnce();
        expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });

    it('can just say what happened, with no Undo', async () => {
        render(
            <UndoProvider>
                <GotThereFirst />
            </UndoProvider>,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));

        expect(screen.getByRole('status')).toHaveTextContent('Sam got there first.');
        expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });

    it('goes away by itself', () => {
        vi.useFakeTimers();
        render(
            <UndoProvider>
                <RubOut onUndo={vi.fn()} />
            </UndoProvider>,
        );

        act(() => screen.getByRole('button', { name: 'Take name off' }).click());
        expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();

        act(() => vi.advanceTimersByTime(UNDO_TIMEOUT_MS));

        expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });
});
