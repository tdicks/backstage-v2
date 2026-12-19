import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { fakeApi, json } from '@/features/sheet/testServer';
import { JoinForm } from './JoinForm';
import { WhatYouPlay } from './WhatYouPlay';

const sam = { id: 5, name: 'Sam Taylor', email: 'sam@example.com', is_admin: false, is_guest: false, parts: [] };

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Join Backstage', () => {
    it('joins with a name, email and password', async () => {
        const calls = fakeApi(() => json(201, { data: sam }));
        const onJoined = vi.fn();

        await renderWithProviders(<JoinForm onJoined={onJoined} />);
        await userEvent.type(await screen.findByLabelText(/^Your name/), 'Sam Taylor');
        await userEvent.type(screen.getByLabelText('Email'), 'sam@example.com');
        await userEvent.type(screen.getByLabelText(/^Password/), 'long enough');
        await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
        expect(screen.getByLabelText(/^Password/)).toHaveAttribute('type', 'text');
        await userEvent.click(screen.getByRole('button', { name: 'Join' }));

        await waitFor(() => expect(onJoined).toHaveBeenCalledWith(sam));
        const register = calls.find((call) => call.url.endsWith('/register'));
        expect(register?.body).toEqual({ name: 'Sam Taylor', email: 'sam@example.com', password: 'long enough' });
    });

    it('says what to fix under the field, with a way to log in for a known email', async () => {
        fakeApi(() =>
            json(422, {
                message: 'The given data was invalid.',
                errors: { email: ["There's already an account for jo@example.com."], password: ['Use at least 8 characters.'] },
            }),
        );

        await renderWithProviders(<JoinForm onJoined={vi.fn()} />);
        await userEvent.type(await screen.findByLabelText('Email'), 'jo@example.com');
        await userEvent.click(screen.getByRole('button', { name: 'Join' }));

        expect(await screen.findByText(/There's already an account for jo@example.com./)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Log in instead' })).toHaveAttribute('href', '/login');
        expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
        expect(screen.getByLabelText('Email')).toHaveValue('jo@example.com');
    });
});

describe('Joining with an invite', () => {
    it('says who invited you and sends the invite with the form', async () => {
        const calls = fakeApi(() => json(201, { data: { ...sam, invited: true } }));
        const onJoined = vi.fn();

        await renderWithProviders(<JoinForm onJoined={onJoined} invite="code123" inviterName="Jo Bloggs" />);
        expect(await screen.findByText('✓ Jo Bloggs invited you')).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText(/^Your name/), 'Sam Taylor');
        await userEvent.type(screen.getByLabelText('Email'), 'sam@example.com');
        await userEvent.type(screen.getByLabelText(/^Password/), 'long enough');
        await userEvent.click(screen.getByRole('button', { name: 'Join' }));

        await waitFor(() => expect(onJoined).toHaveBeenCalled());
        expect(calls.find((call) => call.url.endsWith('/register'))?.body).toEqual({
            name: 'Sam Taylor',
            email: 'sam@example.com',
            password: 'long enough',
            invite: 'code123',
        });
    });

    it('offers to join without an invite that ran out while filling in the form', async () => {
        fakeApi(() => json(422, { message: 'Invalid', errors: { invite: ['That invite has run out.'] } }));
        const onDropInvite = vi.fn();

        await renderWithProviders(<JoinForm onJoined={vi.fn()} invite="old" inviterName="Jo Bloggs" onDropInvite={onDropInvite} />);
        await userEvent.click(await screen.findByRole('button', { name: 'Join' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Join without it' }));

        expect(onDropInvite).toHaveBeenCalled();
    });
});

describe('What do you play?', () => {
    const parts = [
        { id: 1, name: 'Vocals', is_standard: true },
        { id: 4, name: 'Bass', is_standard: true },
        { id: 9, name: 'Kazoo', is_standard: false },
    ];

    it('saves the standard parts you pick', async () => {
        const calls = fakeApi((call) => (call.method === 'GET' ? json(200, { data: parts }) : json(200, { data: { ...sam, parts: [] } })));
        const onDone = vi.fn();

        await renderWithProviders(<WhatYouPlay name="Sam" onDone={onDone} />);
        const group = await screen.findByRole('group', { name: 'What do you play?' });
        await userEvent.click(await within(group).findByRole('button', { name: 'Bass' }));
        expect(within(group).queryByRole('button', { name: 'Kazoo' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Done' }));

        await waitFor(() => expect(onDone).toHaveBeenCalled());
        expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ part_ids: [4] });
    });

    it('can be skipped', async () => {
        const calls = fakeApi(() => json(200, { data: parts }));
        const onDone = vi.fn();

        await renderWithProviders(<WhatYouPlay name="Sam" onDone={onDone} />);
        await userEvent.click(await screen.findByRole('button', { name: 'Skip for now' }));

        expect(onDone).toHaveBeenCalled();
        expect(calls.filter((call) => call.method !== 'GET')).toEqual([]);
    });
});
