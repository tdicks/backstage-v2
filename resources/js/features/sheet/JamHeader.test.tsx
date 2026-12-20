import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { DeleteJam, JamHeader } from './JamHeader';
import { sheetKeys, type JamSheet, type Venue } from './queries';
import { fakeApi, json, type Call } from './testServer';

const crown: Venue = {
    id: 5,
    name: 'The Crown',
    address: '12 High St, Kingston',
    map_url: 'https://www.google.com/maps/search/?api=1&query=The%20Crown%2C%2012%20High%20St%2C%20Kingston',
};
const hopPole: Venue = { id: 6, name: 'The Hop Pole', address: null, map_url: 'https://www.google.com/maps/search/?api=1&query=The%20Hop%20Pole' };

function sheet(overrides: Partial<JamSheet> = {}): JamSheet {
    return {
        id: 3,
        version: 4,
        name: 'Friday jam',
        starts_on: '2027-01-15',
        start_time: '20:00',
        venue: crown,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: { id: 9, name: 'Lee', kind: 'someone', attendance: null, is_here: false },
        your_attendance: null,
        your_check_in: null,
        door: null,
        abilities: {
            set_attendance: true, check_in: false, check_in_others: false,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false, reopen_jam: false,
            move_on: false,
            arrange: false,
        },
        tonight: null,
        sets: [],
        ...overrides,
    };
}

const admin = { set_attendance: true, check_in: false, check_in_others: false, update: true, delete: true, start_set: true, start_jam: false, finish_jam: false, reopen_jam: false, move_on: false, arrange: false };

afterEach(() => {
    vi.unstubAllGlobals();
});

async function renderHeader(jam: JamSheet, respond: (call: Call) => Response = () => json(200, { data: jam })) {
    const calls = fakeApi((call) => {
        if (call.method === 'GET') {
            return json(200, { data: call.url.endsWith('/venues') ? [crown, hopPole] : jam });
        }

        return respond(call);
    });
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(jam.id), jam);

    await renderWithProviders(
        <UndoProvider>
            <JamHeader sheet={jam} />
            {jam.abilities.delete ? <DeleteJam sheet={jam} /> : null}
        </UndoProvider>,
        { queryClient },
    );

    return { calls, writes: () => calls.filter((call) => call.method !== 'GET') };
}

describe('JamHeader', () => {
    it('shows when and where, with a link that opens the venue in a maps app', async () => {
        await renderHeader(sheet());

        expect(screen.getByText(/Fri 15 Jan/)).toBeInTheDocument();
        expect(screen.getByText('8pm')).toBeInTheDocument();
        expect(screen.getByText('The Crown')).toBeInTheDocument();
        expect(screen.getByText('12 High St, Kingston')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open in Maps' })).toHaveAttribute('href', crown.map_url);
    });

    it('gives members nothing to change', async () => {
        await renderHeader(sheet());

        expect(screen.queryByRole('button', { name: /Change/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Close sign-ups' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Delete this jam' })).not.toBeInTheDocument();
    });

    it('lets an admin change a line in place, sending the version they saw', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object), version: 5 } }));

        await userEvent.click(screen.getByRole('button', { name: 'Change the name, Friday jam' }));
        const name = screen.getByLabelText('Name');
        expect(name).toHaveFocus();
        await userEvent.clear(name);
        await userEvent.type(name, 'New year jam');
        await userEvent.tab();

        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/jams/3'), method: 'PATCH', body: { name: 'New year jam', version: 4 } }]);
        expect(await screen.findByText('Saved')).toBeInTheDocument();
    });

    it('picks another saved venue with one tap', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, () => json(200, { data: { ...jam, venue: hopPole, version: 5 } }));

        await userEvent.click(screen.getByRole('button', { name: 'Change the venue, The Crown' }));
        await userEvent.click(await screen.findByRole('button', { name: 'The Hop Pole' }));

        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/jams/3'), method: 'PATCH', body: { venue_id: 6, version: 4 } }]);
    });

    it('closes sign-ups with Undo', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object) } }));

        await userEvent.click(screen.getByRole('button', { name: 'Close sign-ups' }));

        expect(writes()[0]?.body).toEqual({ is_taking_names: false, version: 4 });
        expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
    });

    it('deletes the jam only once its name is typed', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, () => new Response(null, { status: 204 }));

        await userEvent.click(screen.getByRole('button', { name: 'Delete this jam' }));
        const dialog = screen.getByRole('dialog', { name: 'Delete Friday jam?' });
        const confirm = within(dialog).getByRole('button', { name: 'Delete jam' });
        expect(confirm).toBeDisabled();

        fireEvent.change(within(dialog).getByLabelText(/Type/), { target: { value: 'friday jam' } });
        await userEvent.click(confirm);

        expect(writes()).toEqual([{ url: expect.stringMatching(/\/api\/v1\/jams\/3\?name=Friday(%20|\+)jam$/), method: 'DELETE', body: null }]);
    });
});
