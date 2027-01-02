import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from './testServer';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet } from './queries';

type Person = NonNullable<JamSheet['host']>;

const you: Person = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: 'coming', is_here: false };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', photo_url: null, attendance: 'coming', is_here: true };
const marcus: Person = { id: 9, name: 'Marcus', kind: 'someone', photo_url: null, attendance: 'coming', is_here: false };

function priyasSet(): SheetSet {
    return {
        id: 1,
        version: 1,
        name: "Priya's set",
        aimed_at: null,
        is_featured: false,
        mark: null,
        free_jam: null,
        is_taking_names: true,
        is_taking_names_on_set: true,
        is_looking_for_performers: false,
        description: null,
        owner: { id: 10, name: 'Priya', kind: 'someone', photo_url: null, attendance: null, is_here: false },
        helpers: [],
        edit_as: null,
        is_planned: false,
        jam_id: 1,
        abilities: {
            manage: false,
            rename: false,
            manage_helpers: false,
            hand_over: false,
            leave: false,
            tick_off: false,
            ask_to_play: false,
            reset_played: false,
            put_on_jam: false,
            take_off_jam: false,
            feature: false,
            aim: false,
            look_for_performers: false,
        },
        songs: [
            {
                id: 11,
                song_id: 1011,
                title: 'Valerie',
                artist: 'Amy Winehouse',
                note: null,
                lyrics_url: '#',
                tab_url: '#',
                play_url: '#',
                played_at: null,
                is_skipped: false,
                slots: [
                    {
                        id: 1,
                        version: 1,
                        part: { id: 1, name: 'Drums', short_name: null },
                        person: jo,
                        asks: [],
                        swap_asks: [],
                        interested: [],
                        abilities: { sign_up: false, swap_to: false, take_name_off: false, ask_to_swap: false, show_interest: false },
                        ask_to_swap_refusal: null,
                        would_free: [],
                    },
                    {
                        id: 2,
                        version: 1,
                        part: { id: 2, name: 'Keys', short_name: null },
                        person: marcus,
                        asks: [],
                        swap_asks: [],
                        interested: [],
                        abilities: { sign_up: false, swap_to: false, take_name_off: false, ask_to_swap: false, show_interest: false },
                        ask_to_swap_refusal: null,
                        would_free: [],
                    },
                ],
            },
        ],
    };
}

function sheet(overrides: Partial<JamSheet> = {}): JamSheet {
    return {
        id: 3,
        version: 1,
        name: 'Friday jam',
        starts_on: '2027-01-08',
        start_time: '20:00',
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: null,
        your_attendance: 'coming',
        your_arriving_at: null,
        your_check_in: null,
        abilities: {
            set_attendance: true,
            check_in: true,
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
        door: { here: [{ person: jo, at: '19:40' }], going: [you, marcus] },
        sets: [priyasSet()],
        going: { count: 0, people: [] },
        ...overrides,
    };
}

const checkedIn = () =>
    sheet({
        your_check_in: '19:46',
        door: {
            here: [
                { person: { ...you, is_here: true }, at: '19:46' },
                { person: jo, at: '19:40' },
            ],
            going: [marcus],
        },
    });

afterEach(() => {
    vi.unstubAllGlobals();
});

async function renderSheet(start: JamSheet) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(start.id), start);

    await renderWithProviders(
        <UndoProvider>
            <JamSheetView jamId={start.id} />
        </UndoProvider>,
        { queryClient },
    );
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

describe('Checking in on the night', () => {
    it('asks "Are you here?" in place of "Are you going?", and checks you in with Undo', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'PUT' ? checkedIn() : sheet() }));
        await renderSheet(sheet());

        expect(screen.queryByRole('group', { name: 'Are you going?' })).not.toBeInTheDocument();
        await userEvent.click(within(screen.getByRole('group', { name: 'Are you here?' })).getByRole('button', { name: 'I’m here' }));

        expect(await screen.findByText('You’re here · 19:46')).toBeInTheDocument();
        expect(screen.getByText('You’re checked in at Friday jam')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/here', 'DELETE /api/v1/jams/3/here']));
    });

    it('takes you off with "Not here"', async () => {
        const calls = fakeApi(() => json(200, { data: sheet() }));
        await renderSheet(checkedIn());

        await userEvent.click(screen.getByRole('button', { name: 'Not here' }));

        expect(await screen.findByRole('button', { name: 'I’m here' })).toBeInTheDocument();
        expect(writes(calls)).toEqual(['DELETE /api/v1/jams/3/here']);
    });

    it("shows who's here and who's coming but not here yet", async () => {
        fakeApi(() => json(200, { data: checkedIn() }));
        await renderSheet(checkedIn());

        await userEvent.click(screen.getByRole('button', { name: /You and 1 other/ }));

        const list = screen.getByRole('group', { name: "Who's here" });
        const here = within(within(list).getByRole('list', { name: 'Here' })).getAllByRole('listitem');
        expect(here).toHaveLength(2);
        expect(here[0]).toHaveTextContent('You');
        expect(here[1]).toHaveTextContent('Jo');
        expect(within(list).getByRole('list', { name: 'Coming, not here yet' })).toHaveTextContent('Marcus');
        expect(within(list).queryByRole('button', { name: '+ Check someone in' })).not.toBeInTheDocument();
    });

    it('lets any member write in a guest, but not check members in or out (agreed 2026-12-27)', async () => {
        const member = checkedIn();
        member.abilities = { ...member.abilities, write_in_guest: true };
        const calls = fakeApi((call) => json(200, { data: member, ...(call.url.endsWith('/guests') ? { meta: { person_id: 41 } } : {}) }));
        await renderSheet(member);

        await userEvent.click(screen.getByRole('button', { name: /You and 1 other/ }));
        expect(screen.queryByRole('button', { name: '+ Check someone in' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '− Check someone out' })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '+ Write in a guest' }));
        await userEvent.type(screen.getByRole('textbox', { name: "Guest's name" }), 'Alex Rivera');
        await userEvent.click(screen.getByRole('button', { name: 'Check Alex Rivera in' }));
        expect(await screen.findByText('Wrote Alex Rivera in')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['POST /api/v1/jams/3/here/guests', 'DELETE /api/v1/jams/3/here/41']));
    });

    it('lets the host check people in and out with the buttons, and write in a guest; names open cards (agreed 2026-12-27)', async () => {
        const host = checkedIn();
        host.abilities = { ...host.abilities, check_in_others: true };
        const calls = fakeApi((call) => json(200, { data: host, ...(call.url.endsWith('/guests') ? { meta: { person_id: 40 } } : {}) }));
        await renderSheet(host);

        await userEvent.click(screen.getByRole('button', { name: /You and 1 other/ }));
        const here = screen.getByRole('list', { name: 'Here' });
        const going = screen.getByRole('list', { name: 'Coming, not here yet' });
        expect(within(here).queryByRole('button')).not.toBeInTheDocument();
        expect(within(going).queryByRole('button')).not.toBeInTheDocument();
        expect(within(going).getByRole('link', { name: /Marcus/ })).toHaveAttribute('href', `/people/${marcus.id}`);

        await userEvent.click(screen.getByRole('button', { name: '+ Check someone in' }));
        await userEvent.click(await screen.findByRole('button', { name: /^Check Marcus in/ }));
        expect(await screen.findByText('Checked Marcus in')).toBeInTheDocument();

        const other = host.door!.here.find((entry) => entry.person.kind !== 'you')!.person;
        await userEvent.click(screen.getByRole('button', { name: '− Check someone out' }));
        const tray = screen.getByRole('group', { name: 'Check someone out' });
        expect(within(tray).queryByRole('button', { name: /Check You out/ })).not.toBeInTheDocument();
        await userEvent.click(within(tray).getByRole('button', { name: new RegExp(`^Check ${other.name} out`) }));
        expect(await screen.findByText(`Took ${other.name} off who's here`)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '+ Write in a guest' }));
        await userEvent.type(screen.getByRole('textbox', { name: "Guest's name" }), 'Big Steve');
        await userEvent.click(screen.getByRole('button', { name: 'Check Big Steve in' }));
        expect(await screen.findByText('Wrote Big Steve in')).toBeInTheDocument();

        expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/here/9', `DELETE /api/v1/jams/3/here/${other.id}`, 'POST /api/v1/jams/3/here/guests']);
        expect(calls.find((call) => call.url.endsWith('/guests'))?.body).toEqual({ name: 'Big Steve' });
    });

    it('marks names on songs still to come who are not here yet, once the jam is on', async () => {
        fakeApi(() => json(200, { data: sheet({ status: 'in_session' }) }));
        await renderSheet(sheet({ status: 'in_session' }));

        const set = screen.getByRole('article', { name: "Priya's set" });
        expect(within(set).getByRole('group', { name: /Keys, Marcus, Not here yet/ })).toBeInTheDocument();
        expect(within(set).queryByRole('group', { name: /Drums, Jo, Not here yet/ })).not.toBeInTheDocument();
    });

    it('says "Just you so far" when you are the only one here', async () => {
        const alone = sheet({ your_check_in: '19:46', door: { here: [{ person: { ...you, is_here: true }, at: '19:46' }], going: [] } });
        fakeApi(() => json(200, { data: alone }));
        await renderSheet(alone);

        expect(screen.getByRole('button', { name: /Just you so far/ })).toBeInTheDocument();
    });

    it('counts the others when you are here', async () => {
        const withYou = sheet({
            your_check_in: '19:46',
            door: {
                here: [
                    { person: { ...you, is_here: true }, at: '19:46' },
                    { person: jo, at: '19:40' },
                    { person: { ...marcus, is_here: true }, at: '19:50' },
                ],
                going: [],
            },
        });
        fakeApi(() => json(200, { data: withYou }));
        await renderSheet(withYou);

        expect(screen.getByRole('button', { name: /You and 2 others/ })).toBeInTheDocument();
    });

    it('counts everyone when you are not here', async () => {
        const withoutYou = sheet({
            door: {
                here: [
                    { person: jo, at: '19:40' },
                    { person: { ...marcus, is_here: true }, at: '19:50' },
                ],
                going: [you],
            },
        });
        fakeApi(() => json(200, { data: withoutYou }));
        await renderSheet(withoutYou);

        expect(screen.getByRole('button', { name: /^2 here/ })).toBeInTheDocument();
    });

    it('keeps "Are you going?" before check-in opens', async () => {
        fakeApi(() => json(200, { data: sheet({ door: null }) }));
        await renderSheet(sheet({ door: null }));

        expect(screen.getByRole('group', { name: 'Are you going?' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'I’m here' })).not.toBeInTheDocument();
    });
});
