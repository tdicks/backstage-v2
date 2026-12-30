import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import type { Me } from '@/features/auth/queries';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { renderWithProviders } from '@/lib/test/render';
import { WhatYouPlayView } from './WhatYouPlayView';

const parts = [
    { id: 1, name: 'Vocals', is_standard: true, players: 9 },
    { id: 4, name: 'Bass', is_standard: true, players: 3 },
    { id: 7, name: 'Harmonica', is_standard: false, players: 1 },
    { id: 8, name: 'Sax', is_standard: false, players: 4 },
    { id: 9, name: 'Saxophone', is_standard: false, players: 1 },
];

const sam: Me = {
    id: 5,
    name: 'Sam Taylor',
    email: 'sam@example.com',
    pending_email: null,
    email_confirmed: true,
    confirm_by: null,
    locked: false,
    invited: false,
    has_password: true,
    can_invite: true,
    is_admin: false,
    is_guest: false,
    tips: null,
    tips_seen: [],
    suggestions: true,
    person_id: 1,
    bio: null,
    photo_url: null,
    show_in_people: true,
    parts: [
        { id: 4, name: 'Bass' },
        { id: 7, name: 'Harmonica' },
    ],
};

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET' && new URL(call.url).pathname.endsWith('/me/parts'));

/** Like the API: a part written in joins the shared list. */
function server() {
    const list = [...parts];

    return fakeApi((call) => {
        if (call.method === 'GET') {
            return json(200, { data: list });
        }

        if (call.method === 'POST') {
            list.push({ id: 10, name: 'Mandolin', is_standard: false, players: 1 });

            return json(200, { data: { ...sam, parts: [...sam.parts, { id: 10, name: 'Mandolin' }] } });
        }

        const ids = (call.body as { part_ids: number[] }).part_ids;

        return json(200, { data: { ...sam, parts: parts.filter((part) => ids.includes(part.id)) } });
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('What you play', () => {
    it('shows the standard parts and your own, and saves each tap', async () => {
        const calls = server();

        await renderWithProviders(
            <UndoProvider>
                <WhatYouPlayView me={sam} />
            </UndoProvider>,
        );
        const group = screen.getByRole('group', { name: 'What you play' });
        await userEvent.click(await within(group).findByRole('button', { name: 'Vocals' }));

        expect(within(group).getByRole('button', { name: 'Harmonica' })).toHaveAttribute('aria-pressed', 'true');
        expect(within(group).queryByRole('button', { name: 'Sax' })).not.toBeInTheDocument();
        await waitFor(() => expect(writes(calls).at(-1)?.body).toEqual({ part_ids: [4, 7, 1] }));
        expect(await screen.findByText('✓ Saved')).toBeInTheDocument();
    });

    it('takes a part off with Undo', async () => {
        const calls = server();

        await renderWithProviders(
            <UndoProvider>
                <WhatYouPlayView me={sam} />
            </UndoProvider>,
        );
        await userEvent.click(await screen.findByRole('button', { name: 'Bass' }));
        expect(await screen.findByText('Took off Bass')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls).map((call) => call.body)).toEqual([{ part_ids: [7] }, { part_ids: [7, 4] }]));
        expect(screen.getByRole('button', { name: 'Bass' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('picks something else from the shared list, saying how many play it', async () => {
        const calls = server();

        await renderWithProviders(
            <UndoProvider>
                <WhatYouPlayView me={sam} />
            </UndoProvider>,
        );
        await screen.findByRole('button', { name: 'Vocals' });
        await userEvent.type(screen.getByLabelText(/^Something else/), 'sax');
        const matches = screen.getByRole('list', { name: 'Matching parts' });
        expect(within(matches).getByText('4 people play this')).toBeInTheDocument();
        expect(within(matches).queryByText(/\+ Add/)).not.toBeInTheDocument();
        await userEvent.click(within(matches).getByRole('button', { name: /^Saxophone/ }));

        await waitFor(() => expect(writes(calls).at(-1)?.body).toEqual({ part_ids: [4, 7, 9] }));
        expect(screen.getByRole('button', { name: 'Saxophone' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('writes in a part nobody has added yet', async () => {
        const calls = server();

        await renderWithProviders(
            <UndoProvider>
                <WhatYouPlayView me={sam} />
            </UndoProvider>,
        );
        await screen.findByRole('button', { name: 'Vocals' });
        await userEvent.type(screen.getByLabelText(/^Something else/), 'Mandolin');
        await userEvent.click(screen.getByRole('button', { name: '+ Add “Mandolin”' }));

        await waitFor(() => expect(writes(calls).at(-1)).toMatchObject({ method: 'POST', body: { name: 'Mandolin' } }));
        expect(await screen.findByRole('button', { name: 'Mandolin' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByLabelText(/^Something else/)).toHaveValue('');
    });
});
