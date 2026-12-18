import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient } from '@/lib/test/render';
import { ExampleSheet } from './ExampleSheet';

function renderSheet() {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <UndoProvider>
                <ExampleSheet saveDelayMs={0} />
            </UndoProvider>
        </QueryClientProvider>,
    );
}

describe('ExampleSheet', () => {
    it('signs you up when you tap a free slot', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for guitar on Valerie, one of your parts' }));

        expect(screen.getByRole('button', { name: 'Take your name off guitar on Valerie' })).toBeInTheDocument();
    });

    it('takes your name off and can put it back', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Take your name off bass on Valerie' }));
        expect(screen.getByRole('button', { name: 'Sign up for bass on Valerie, one of your parts' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
    });

    it('highlights only your parts and the gaps in your own set', () => {
        renderSheet();

        expect(screen.getByRole('button', { name: 'Sign up for drums on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for keys on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for bass on Enter Sandman, a gap in your set' })).toBeInTheDocument();
    });

    it('lets you answer when the owner has asked you', async () => {
        renderSheet();

        expect(screen.getByRole('group', { name: 'Vocals, Asked Jo' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: "I'm in" }));

        expect(screen.getByRole('button', { name: 'Take your name off bass on Superstition' })).toBeInTheDocument();
    });

    it('does not let you sign up to a set that is not taking names', () => {
        renderSheet();

        expect(screen.queryByRole('button', { name: /Mr Brightside/ })).not.toBeInTheDocument();
        expect(screen.getAllByText('Not taking names').length).toBeGreaterThan(0);
    });
});
