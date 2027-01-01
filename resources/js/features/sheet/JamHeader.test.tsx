import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { daysAway, JamHeader } from './JamHeader';
import { sheetKeys, type JamSheet, type Venue } from './queries';
import { fakeApi, json, type Call } from './testServer';

const crown: Venue = {
    id: 5,
    name: 'The Crown',
    address: '12 High St, Kingston',
    map_url: 'https://www.google.com/maps/search/?api=1&query=The%20Crown%2C%2012%20High%20St%2C%20Kingston',
};
const laptop = { id: 1, name: 'Stage laptop' };
const barTv = { id: 2, name: 'Bar TV' };
const hopPole: Venue = { id: 6, name: 'The Hop Pole', address: null, map_url: 'https://www.google.com/maps/search/?api=1&query=The%20Hop%20Pole' };

function sheet(overrides: Partial<JamSheet> = {}): JamSheet {
    return {
        id: 3,
        version: 4,
        name: 'Friday jam',
        starts_on: '2027-01-15',
        start_time: '20:00',
        day_word: 'tonight',
        end_time: null,
        venue: crown,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: { id: 9, name: 'Lee', kind: 'someone', photo_url: null, attendance: null, is_here: false },
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        abilities: {
            set_attendance: true,
            check_in: false,
            check_in_others: false,
            write_in_guest: false,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false,
            reopen_jam: false,
            move_on: false,
            arrange: false,
            plan: false,
            aim: false,
        },
        timings: null,
        tonight: null,
        plan: null,
        answers: null,
        going: { count: 0, people: [] },
        sets: [],
        ...overrides,
    };
}

const admin = {
    set_attendance: true,
    check_in: false,
    check_in_others: false,
    write_in_guest: false,
    update: true,
    delete: true,
    start_set: true,
    start_jam: false,
    finish_jam: false,
    reopen_jam: false,
    move_on: false,
    arrange: false,
    plan: false,
    aim: false,
};

afterEach(() => {
    vi.unstubAllGlobals();
});

async function renderHeader(jam: JamSheet, respond: (call: Call) => Response = () => json(200, { data: jam })) {
    const calls = fakeApi((call) => {
        if (call.method === 'GET') {
            const list = call.url.endsWith('/venues') ? [crown, hopPole] : call.url.endsWith('/displays') ? [laptop, barTv] : null;

            return json(200, { data: list ?? jam });
        }

        return respond(call);
    });
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(jam.id), jam);

    await renderWithProviders(
        <UndoProvider>
            <JamHeader sheet={jam} />
        </UndoProvider>,
        { queryClient },
    );

    return { calls, writes: () => calls.filter((call) => call.method !== 'GET') };
}

const openDetails = () => userEvent.click(screen.getByRole('button', { name: /^Fri 15 Jan (2027 )?· 8pm/ }));

describe('JamHeader', () => {
    it('puts the name on the desk with where it stands, and when, where and who hosts a line each', async () => {
        await renderHeader(sheet());

        expect(screen.getByRole('heading', { level: 1, name: 'Friday jam' })).toBeInTheDocument();
        expect(screen.getByText('Sign-ups open')).toBeInTheDocument();
        const facts = screen.getByRole('button', { name: /^Fri 15 Jan (2027 )?· 8pm/ });
        expect(facts).toHaveAttribute('aria-expanded', 'false');
        expect(within(facts).getByText('The Crown')).toBeInTheDocument();
        expect(facts).toHaveTextContent('Hosted by Lee');
        expect(facts.querySelectorAll('svg')).toHaveLength(4);
        expect(screen.queryByText(/12 High St/)).not.toBeInTheDocument();
    });

    it('says Tonight on the night, with when it started, and keeps where and who hosts', async () => {
        await renderHeader(sheet({ status: 'in_session' }));

        const facts = screen.getByRole('button', { name: /^Tonight · started 8pm/ });
        expect(facts).toHaveTextContent('The Crown');
        expect(facts).toHaveTextContent('Hosted by Lee');
        expect(facts).not.toHaveTextContent('days');
    });

    it('opens the details: the address on the pin line, Maps, Calendar and Share', async () => {
        await renderHeader(sheet());
        await openDetails();

        expect(screen.getByText(/12 High St, Kingston/)).toBeInTheDocument();
        const details = screen.getByRole('group', { name: 'Friday jam: details' });
        expect(within(details).getByRole('link', { name: 'Maps' })).toHaveAttribute('href', crown.map_url);
        expect(within(details).getByRole('link', { name: 'Add Friday jam to your calendar' })).toHaveAttribute('href', '/api/v1/jams/3/calendar');
        expect(within(details).getByRole('button', { name: 'Share' })).toBeInTheDocument();
    });

    it('shares the link, or copies it where sharing is not offered', async () => {
        const writeText = vi.fn(() => Promise.resolve());
        vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
        await renderHeader(sheet());
        await openDetails();

        await userEvent.click(screen.getByRole('button', { name: 'Share' }));

        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/jams/3`);
        expect(await screen.findByText('Link copied')).toBeInTheDocument();
    });

    it('gives members nothing to change', async () => {
        await renderHeader(sheet());
        await openDetails();

        expect(screen.queryByRole('button', { name: /Change/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Close sign-ups' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Delete jam' })).not.toBeInTheDocument();
    });

    const openOptions = () => userEvent.click(screen.getByRole('button', { name: 'Jam options' }));

    it('has no in-place editing: the name and description change under the cog, with Save and Undo', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object), version: 5 } }));

        expect(screen.queryByRole('button', { name: /Change the name/ })).not.toBeInTheDocument();
        await openOptions();
        // The cog takes the place of Are you going? while open.
        expect(screen.getByRole('group', { name: 'Friday jam options' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /^Name and description/ }));
        const name = screen.getByLabelText('Name');
        expect(name).not.toHaveFocus();
        await userEvent.clear(name);
        await userEvent.type(name, 'New year jam');
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/jams/3'), method: 'PATCH', body: { name: 'New year jam', version: 4 } }]);
        expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
    });

    it('changes when it is from the When row, offering 6pm when there is no start time, and opens no picker by itself', async () => {
        const jam = sheet({ abilities: admin, start_time: null });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object), version: 5 } }));

        await openOptions();
        await userEvent.click(screen.getByRole('button', { name: /^When/ }));
        expect(screen.getByLabelText('Date')).not.toHaveFocus();
        expect(screen.getByLabelText('Starts')).toHaveValue('18:00');
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(writes()[0]?.body).toEqual({ start_time: '18:00', version: 4 });
    });

    it('sets when the jam ends from the When row', async () => {
        const jam = sheet({ abilities: admin, start_time: '20:00', end_time: null });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object), version: 5 } }));

        await openOptions();
        await userEvent.click(screen.getByRole('button', { name: /^When/ }));
        fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '00:00' } });
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        // Agreed 2026-12-24: a jam has an end time.
        expect(writes()[0]?.body).toEqual({ end_time: '00:00', version: 4 });
    });

    it('shows when the jam runs, start to end', async () => {
        const jam = sheet({ abilities: admin, start_time: '20:00', end_time: '00:00' });
        await renderHeader(jam, () => json(200, { data: jam }));

        await openOptions();
        expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('8pm–midnight');
    });

    it('picks another saved venue with one tap, from the Venue row', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, () => json(200, { data: { ...jam, venue: hopPole, version: 5 } }));

        await openOptions();
        await userEvent.click(screen.getByRole('button', { name: /^Venue/ }));
        await userEvent.click(await screen.findByRole('button', { name: 'The Hop Pole' }));

        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/jams/3'), method: 'PATCH', body: { venue_id: 6, version: 4 } }]);
    });

    it('points the jam at a display from the Live display row, or none by tapping it again (agreed 2026-12-26)', async () => {
        const jam = sheet({ abilities: admin, display: laptop });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object) } }));

        await openOptions();
        expect(screen.getByRole('button', { name: /^Live display/ })).toHaveTextContent('Stage laptop');
        await userEvent.click(screen.getByRole('button', { name: /^Live display/ }));
        expect(await screen.findByRole('button', { name: 'Stage laptop', pressed: true })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Bar TV' }));

        expect(writes()[0]?.body).toEqual({ display_id: 2, version: 4 });
        expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
    });

    it('closes sign-ups with a switch, with Undo', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, (call) => json(200, { data: { ...jam, ...(call.body as object) } }));

        await openOptions();
        await userEvent.click(screen.getByRole('switch', { name: 'Sign-ups' }));

        expect(writes()[0]?.body).toEqual({ is_taking_names: false, version: 4 });
        expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
    });

    it('deletes the jam only once its name is typed', async () => {
        const jam = sheet({ abilities: admin });
        const { writes } = await renderHeader(jam, () => new Response(null, { status: 204 }));

        await openOptions();
        await userEvent.click(screen.getByRole('button', { name: 'Delete jam' }));
        const dialog = screen.getByRole('dialog', { name: 'Delete Friday jam?' });
        const confirm = within(dialog).getByRole('button', { name: 'Delete jam' });
        expect(confirm).toBeDisabled();

        fireEvent.change(within(dialog).getByLabelText(/Type/), { target: { value: 'friday jam' } });
        await userEvent.click(confirm);

        expect(writes()).toEqual([{ url: expect.stringMatching(/\/api\/v1\/jams\/3\?name=Friday(%20|\+)jam$/), method: 'DELETE', body: null }]);
    });

    it('says how soon a jam is, for the next fortnight only', () => {
        const today = new Date(2027, 0, 11);

        expect(daysAway('2027-01-11', today)).toBe('today');
        expect(daysAway('2027-01-12', today)).toBe('tomorrow');
        expect(daysAway('2027-01-15', today)).toBe('in 4 days');
        expect(daysAway('2027-01-30', today)).toBeNull();
        expect(daysAway('2027-01-10', today)).toBeNull();
    });
});
