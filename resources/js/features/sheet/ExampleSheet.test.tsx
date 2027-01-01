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
    it('signs you up when you tap a free part, then Take it, as a note of its own', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for guitar on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take guitar on Valerie' }));

        expect(screen.getByRole('button', { name: 'Take your name off guitar on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Sign up for guitar on Valerie' })).not.toBeInTheDocument();
    });

    it("shows a note for each of a person's parts on a song", () => {
        renderSheet();

        expect(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Vocals, Jo' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Keys, Jo' })).toBeInTheDocument();
    });

    it('takes your name off the part you tap and keeps your others, with undo', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Take your name off bass on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off bass on Valerie' }));

        expect(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for bass on Valerie' })).toBeInTheDocument();
        expect(screen.getByText('Removed you from bass on Valerie')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
    });

    it('takes your name off several parts one at a time', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for guitar on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take guitar on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take your name off guitar on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off guitar on Valerie' }));

        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for backing vocals on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for guitar on Valerie' })).toBeInTheDocument();
        expect(screen.getByText('Removed you from guitar on Valerie')).toBeInTheDocument();
    });

    it('takes your name off all your parts on a song', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take your name off bass on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off bass on Valerie' }));

        expect(screen.getByRole('button', { name: 'Sign up for backing vocals on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for bass on Valerie' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Take your name off .* on Valerie/ })).not.toBeInTheDocument();
    });

    it('puts back only the part you last took off when you undo', async () => {
        renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off backing vocals on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take your name off bass on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off bass on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(screen.getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for backing vocals on Valerie' })).toBeInTheDocument();
    });

    it('takes your name off, after Take my name off, when you only have one part on the song', async () => {
        renderSheet();

        await userEvent.click(
            screen.getByRole('button', {
                name: 'Take your name off guitar on Enter Sandman',
            }),
        );
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off guitar on Enter Sandman' }));

        expect(
            screen.getByRole('button', {
                name: 'Sign up for guitar on Enter Sandman',
            }),
        ).toBeInTheDocument();
    });

    it('lets you answer when the owner has asked you', async () => {
        renderSheet();

        expect(screen.getByRole('group', { name: 'Vocals, Asked Jo' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: "I'm in" }));

        expect(
            screen.getByRole('button', {
                name: 'Take your name off bass on Superstition',
            }),
        ).toBeInTheDocument();
    });

    it('does not let you sign up to a set whose sign-ups are closed', () => {
        renderSheet();

        expect(screen.queryByRole('button', { name: /Mr Brightside/ })).not.toBeInTheDocument();
        expect(screen.getAllByText('Closed').length).toBeGreaterThan(0);
    });
});
