import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { useRouterState } from '@tanstack/react-router';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { renderSetPage } from '@/lib/test/renderSetPage';
import { fakeApi, json, type Call } from './testServer';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot } from './queries';

const you = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;
const jo = { id: 8, name: 'Jo', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;

function slot(id: number, part: string, person: SheetSlot['person'] = null): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        interested: [],
        abilities: { sign_up: person === null, swap_to: false, take_name_off: person?.kind === 'you', ask_to_swap: false, show_interest: false },
        ask_to_swap_refusal: null,
        would_free: [],
    };
}

function yourSet(overrides: Partial<SheetSet> = {}): SheetSet {
    return {
        id: 1,
        version: 1,
        name: "Sam's set",
        aimed_at: null,
        is_featured: false,
        mark: null,
        free_jam: null,
        is_taking_names: true,
        is_taking_names_on_set: true,
        is_looking_for_performers: false,
        description: null,
        owner: you,
        helpers: [],
        edit_as: null,
        is_planned: false,
        jam_id: 1,
        abilities: {
            manage: true,
            rename: true,
            manage_helpers: true,
            hand_over: true,
            leave: false,
            tick_off: false,
            ask_to_play: true,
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
                lyrics_url: 'https://genius.com/search?q=Valerie%20Amy%20Winehouse',
                tab_url: 'https://www.songsterr.com/?pattern=Valerie%20Amy%20Winehouse',
                play_url: 'https://open.spotify.com/search/Valerie%20Amy%20Winehouse',
                played_at: null,
                is_skipped: false,
                slots: [slot(1, 'Vocals', jo), slot(2, 'Bass')],
            },
            {
                id: 12,
                song_id: 1012,
                title: 'Superstition',
                artist: 'Stevie Wonder',
                note: null,
                lyrics_url: '#',
                tab_url: '#',
                play_url: '#',
                played_at: null,
                is_skipped: false,
                slots: [],
            },
        ],
        ...overrides,
    };
}

function sheetWith(sets: SheetSet[], startSet = true): JamSheet {
    return {
        id: 3,
        version: 1,
        name: 'Friday jam',
        starts_on: '2027-01-09',
        start_time: null,
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: { id: 9, name: 'Lee', kind: 'someone', photo_url: null, attendance: null, is_here: false },
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        going: { count: 0, people: [] },
        abilities: {
            set_attendance: true,
            check_in: false,
            check_in_others: false,
            write_in_guest: false,
            update: false,
            delete: false,
            start_set: startSet,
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
        sets,
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

async function renderSheet(sheet: JamSheet) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(sheet.id), sheet);

    await renderWithProviders(
        <UndoProvider>
            <JamSheetView jamId={sheet.id} />
        </UndoProvider>,
        { queryClient },
    );
}

/** Where the page is, to see where a link or button went. */
function Where() {
    return <p>At {useRouterState({ select: (state) => state.location.pathname })}</p>;
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

describe('Starting and running a set', () => {
    it('starts a new set only once it has a name and Start set, and rubs it out on Undo', async () => {
        const started = yourSet({ id: 5, name: 'Soul corner', songs: [] });
        const sheet = sheetWith([]);
        const calls = fakeApi((call) => {
            if (call.method === 'POST' && call.url.endsWith('/jams/3/sets')) {
                sheet.sets = [started];

                return json(201, { data: started });
            }

            return call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { data: sheet });
        });
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(sheetKeys.jam(3), sheetWith([]));
        await renderWithProviders(
            <UndoProvider>
                <JamSheetView jamId={3} />
                <Where />
            </UndoProvider>,
            { queryClient, path: '/jams/3' },
        );

        await userEvent.click(screen.getByRole('button', { name: '+ Start a new set' }));

        const name = await screen.findByRole('textbox', { name: 'Set name' });
        expect(name).toHaveFocus();
        expect(screen.queryByText(/Only you see/)).not.toBeInTheDocument();
        expect(writes(calls)).toEqual([]);

        await userEvent.type(name, 'Soul corner{Enter}');

        // Straight to the new set's page, to add its songs.
        expect(await screen.findByText('At /sets/5')).toBeInTheDocument();
        expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'Soul corner' });
        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/sets']);
    });

    it('keeps a set on the jam about who plays what: no options, renaming or adding songs, with Manage set ›', async () => {
        fakeApi(() => json(200, { data: sheetWith([yourSet()]) }));
        await renderSheet(sheetWith([yourSet()]));

        const set = screen.getByRole('article', { name: "Sam's set" });
        expect(within(set).getByRole('link', { name: "Manage Sam's set" })).toHaveAttribute('href', '/sets/1');
        expect(within(set).queryByRole('button', { name: 'Set options' })).not.toBeInTheDocument();
        expect(within(set).queryByRole('textbox', { name: 'Set name' })).not.toBeInTheDocument();
        expect(within(set).queryByRole('button', { name: '+ Add a song' })).not.toBeInTheDocument();
        expect(within(set).getByText('Valerie')).toBeInTheDocument();
    });

    it('drops a blank set on Cancel without saving anything', async () => {
        const calls = fakeApi(() => json(200, { data: sheetWith([]) }));
        await renderSheet(sheetWith([]));

        await userEvent.click(screen.getByRole('button', { name: '+ Start a new set' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

        expect(screen.queryByRole('form', { name: 'New set' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Start a new set' })).toBeInTheDocument();
        expect(writes(calls)).toEqual([]);
    });

    it('only offers a new set when you can start one', async () => {
        fakeApi(() => json(200, { data: sheetWith([], false) }));
        await renderSheet(sheetWith([], false));

        expect(screen.queryByRole('button', { name: '+ Start a new set' })).not.toBeInTheDocument();
    });

    it('opens a song from its title row for lyrics, tab and play, and lets the people running it delete it', async () => {
        const server = sheetWith([yourSet()]);
        const calls = fakeApi((call) => {
            if (call.method === 'DELETE') {
                server.sets = [yourSet({ songs: yourSet().songs.slice(1) })];

                return new Response(null, { status: 204 });
            }
            if (call.method === 'POST') {
                server.sets = [yourSet()];
            }

            return json(200, { data: call.method === 'GET' ? server : yourSet() });
        });
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        const line = screen.getByRole('group', { name: 'Valerie: lyrics, tab, play and changes' });
        expect(within(line).getByRole('link', { name: 'Lyrics for Valerie' })).toHaveAttribute('href', 'https://genius.com/search?q=Valerie%20Amy%20Winehouse');
        expect(within(line).getByRole('link', { name: 'Tab for Valerie' })).toHaveAttribute(
            'href',
            'https://www.songsterr.com/?pattern=Valerie%20Amy%20Winehouse',
        );
        expect(within(line).getByRole('link', { name: 'Play for Valerie' })).toHaveAttribute(
            'href',
            'https://open.spotify.com/search/Valerie%20Amy%20Winehouse',
        );
        expect(within(line).queryByRole('button', { name: 'Move up' })).not.toBeInTheDocument();

        await userEvent.click(within(line).getByRole('button', { name: 'Delete song' }));
        expect(screen.queryByText('Valerie')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(writes(calls)).toEqual(['DELETE /api/v1/set-songs/11', 'POST /api/v1/set-songs/11/restore']);
    });

    it('keeps several songs open at once, with the note always under the title', async () => {
        const noted = yourSet({ owner: jo, edit_as: null, abilities: { ...yourSet().abilities, manage: false, tick_off: false } });
        noted.songs[1] = { ...noted.songs[1]!, note: 'Key of E flat' };
        fakeApi(() => json(200, { data: sheetWith([noted]) }));
        await renderSheet(sheetWith([noted]));

        expect(screen.getByText('Key of E flat')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        await userEvent.click(screen.getByRole('button', { name: /^Superstition/ }));

        expect(screen.getByRole('group', { name: 'Valerie: lyrics, tab and play' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Superstition: lyrics, tab and play' })).toBeInTheDocument();
        expect(screen.getByText('Key of E flat')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /^Superstition/ }));
        expect(screen.queryByRole('group', { name: 'Superstition: lyrics, tab and play' })).not.toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Valerie: lyrics, tab and play' })).toBeInTheDocument();
    });

    it('shows only lyrics, tab and play on a set someone else runs, and closes with ✕', async () => {
        const theirs = yourSet({
            owner: jo,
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
        });
        fakeApi(() => json(200, { data: sheetWith([theirs]) }));
        await renderSheet(sheetWith([theirs]));

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));

        const line = screen.getByRole('group', { name: 'Valerie: lyrics, tab and play' });
        expect(within(line).queryByRole('button', { name: 'Delete song' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Valerie/ })).toHaveAttribute('aria-expanded', 'true');

        await userEvent.click(within(line).getByRole('button', { name: 'Close Valerie' }));
        expect(screen.queryByRole('group', { name: 'Valerie: lyrics, tab and play' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Valerie/ })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('button', { name: '+ Add a song' })).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'Set name' })).not.toBeInTheDocument();
    });

    it("leaves removing a part to the song's Remove a part, not the part's tray", async () => {
        fakeApi(() => json(200, { data: sheetWith([yourSet()]) }));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on vocals, Valerie' }));
        const line = screen.getByRole('group', { name: "Jo's on vocals" });
        // Agreed 2026-12-24: rarely used, and "Remove a part" on the song does it.
        expect(within(line).getByRole('button', { name: /^Take Jo off/ })).toBeInTheDocument();
        expect(within(line).queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
    });

    it('asks who is playing a free part, and signs you up on Me', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([yourSet()]) : slot(2, 'Bass', you) }));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        await userEvent.click(within(screen.getByRole('group', { name: "Who's playing bass?" })).getByRole('button', { name: 'Me' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/sign-up']);
    });

    it('takes a part off a song from its line, not from Who is playing', async () => {
        const calls = fakeApi((call) => (call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { data: sheetWith([yourSet()]) })));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        expect(within(screen.getByRole('group', { name: "Who's playing bass?" })).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
        // Tapping the note again closes its tray.
        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        expect(screen.queryByRole('group', { name: "Who's playing bass?" })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        await userEvent.click(screen.getByRole('button', { name: '− Remove a part' }));
        const line = screen.getByRole('group', { name: 'Remove which part from Valerie?' });
        expect(within(line).getByRole('button', { name: 'Remove vocals' })).toHaveAccessibleDescription('Jo comes off too');
        await userEvent.click(within(line).getByRole('button', { name: 'Remove bass' }));

        expect(await screen.findByText('Removed bass from Valerie')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['DELETE /api/v1/slots/2']);
    });

    it('adds a part from a tray under the song: only parts it has not got, closed by tapping the word again', async () => {
        const parts = [
            { id: 1, name: 'Vocals', is_standard: true },
            { id: 2, name: 'Bass', is_standard: true },
            { id: 3, name: 'Drums', is_standard: true },
        ];
        const calls = fakeApi((call) =>
            call.url.endsWith('/parts') && call.method === 'GET'
                ? json(200, { data: parts })
                : json(200, { data: call.method === 'POST' ? yourSet() : sheetWith([yourSet()]) }),
        );
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        const word = screen.getByRole('button', { name: '+ Add a part' });
        await userEvent.click(word);
        expect(word).toHaveAttribute('aria-expanded', 'true');
        const tray = screen.getByRole('group', { name: 'Add a part to Valerie' });
        expect(await within(tray).findByRole('button', { name: 'Add drums' })).toBeInTheDocument();
        expect(within(tray).queryByRole('button', { name: 'Add bass' })).not.toBeInTheDocument();
        expect(within(tray).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
        await userEvent.click(within(tray).getByRole('button', { name: 'Add drums' }));
        expect(writes(calls)).toEqual(['POST /api/v1/set-songs/11/parts']);

        await userEvent.click(screen.getByRole('button', { name: '+ Add a part' }));
        expect(screen.queryByRole('group', { name: 'Add a part to Valerie' })).not.toBeInTheDocument();
    });

    it('counts open parts on each set, with no row of set names above them', async () => {
        fakeApi(() => json(200, { data: sheetWith([yourSet(), yourSet({ id: 2, name: 'Closing set', is_taking_names: false })]) }));
        await renderSheet(sheetWith([yourSet(), yourSet({ id: 2, name: 'Closing set', is_taking_names: false })]));

        expect(screen.queryByRole('navigation', { name: 'Sets' })).not.toBeInTheDocument();
        expect(within(screen.getByRole('article', { name: "Sam's set" })).getByText('1 of 2 parts free')).toBeInTheDocument();
        expect(within(screen.getByRole('article', { name: 'Closing set' })).getByText('Sign-ups closed')).toBeInTheDocument();
    });

    it('folds every set to its card once there are three, and the name opens one', async () => {
        const three = sheetWith([yourSet(), yourSet({ id: 2, name: 'Second set' }), yourSet({ id: 3, name: 'Third set' })]);
        fakeApi(() => json(200, { data: three }));
        await renderSheet(three);

        const name = screen.getByRole('button', { name: "Sam's set" });
        expect(name).toHaveAttribute('aria-expanded', 'false');
        expect(within(screen.getByRole('article', { name: "Sam's set" })).queryByRole('list')).not.toBeInTheDocument();
        await userEvent.click(name);
        expect(name).toHaveAttribute('aria-expanded', 'true');
        expect(within(screen.getByRole('article', { name: "Sam's set" })).getByRole('link', { name: /Manage Sam's set/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Second set' })).toHaveAttribute('aria-expanded', 'false');
    });

    it("says nothing was written on a finished jam's empty sheet, with no prompt to start a set", async () => {
        const finished: JamSheet = { ...sheetWith([]), status: 'finished', is_taking_names: false };
        fakeApi(() => json(200, { data: finished }));
        await renderSheet(finished);

        expect(screen.getByText('Nothing was written on this sheet.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '+ Start a new set' })).not.toBeInTheDocument();
    });

    it('closes sign-ups with a switch, keeping Options open, with Undo', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([yourSet()]) : yourSet({ is_taking_names_on_set: false }) }));
        await renderSetPage(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        const signUps = screen.getByRole('switch', { name: 'Sign-ups' });
        expect(signUps).toBeChecked();
        await userEvent.click(signUps);
        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        // Options stays open after a change.
        expect(screen.getByRole('group', { name: "Sam's set options" })).toBeInTheDocument();

        expect(calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([
            { version: 1, is_taking_names: false },
            { version: 1, is_taking_names: true },
        ]);
    });

    it('lets a collaborator stop collaborating, but not rename the set or choose collaborators', async () => {
        const helped = yourSet({
            owner: jo,
            helpers: [you],
            edit_as: null,
            is_planned: false,
            jam_id: 1,
            abilities: {
                manage: true,
                rename: false,
                manage_helpers: false,
                hand_over: false,
                leave: true,
                tick_off: false,
                ask_to_play: true,
                reset_played: false,
                put_on_jam: false,
                take_off_jam: false,
                feature: false,
                aim: false,
                look_for_performers: false,
            },
        });
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([helped]) : helped }));
        await renderSetPage(sheetWith([helped]));

        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Add a song' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        expect(screen.queryByRole('button', { name: '+ Add a collaborator' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Stop collaborating' }));

        expect(writes(calls)).toEqual(['DELETE /api/v1/sets/1/helpers/7']);
    });
});

describe('Collaborators', () => {
    const priya = { id: 9, name: 'Priya', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;

    it('says who runs the set in a sentence, with names that open cards and remove nobody when tapped', async () => {
        const calls = fakeApi(() => json(200, { data: null }));
        await renderSheet(sheetWith([yourSet({ helpers: [jo, priya] })]));

        const set = screen.getByRole('article', { name: "Sam's set" });
        const jos = within(set).getByRole('link', { name: 'Jo' });
        expect(jos.parentElement).toHaveTextContent('Your set, with Jo and Priya');
        expect(jos).toHaveAttribute('href', `/people/${jo.id}`);
        await userEvent.click(jos);

        expect(writes(calls)).toEqual([]);
    });

    it('adds a collaborator from a tray under the word, one tool open at a time', async () => {
        const lee = { id: 12, name: 'Lee', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;
        const calls = fakeApi((call) => {
            if (new URL(call.url).pathname.endsWith('/people')) {
                return json(200, { data: [you, lee] });
            }

            return json(200, { data: call.method === 'GET' ? sheetWith([yourSet({ helpers: [jo] })]) : yourSet({ helpers: [jo, lee] }) });
        });
        await renderSetPage(sheetWith([yourSet({ helpers: [jo] })]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        await userEvent.click(screen.getByRole('button', { name: '− Remove a collaborator' }));
        await userEvent.click(screen.getByRole('button', { name: '+ Add a collaborator' }));
        expect(screen.queryByRole('group', { name: 'Remove which collaborator?' })).not.toBeInTheDocument();
        const tray = screen.getByRole('group', { name: "Who's collaborating on Sam's set?" });
        expect(within(tray).queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();
        await userEvent.type(within(tray).getByLabelText("Type a member's name"), 'Le');
        await userEvent.click(await within(tray).findByRole('button', { name: 'Add Lee' }));

        expect(await screen.findByText("Added Lee as a collaborator on Sam's set")).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/sets/1/helpers']);
        await userEvent.click(screen.getByRole('button', { name: '+ Add a collaborator' }));
        expect(screen.queryByRole('group', { name: "Who's collaborating on Sam's set?" })).not.toBeInTheDocument();
    });

    it('removes a collaborator from Options, with Undo', async () => {
        const calls = fakeApi((call) =>
            json(200, { data: call.method === 'GET' ? sheetWith([yourSet({ helpers: [jo, priya] })]) : yourSet({ helpers: [priya] }) }),
        );
        await renderSetPage(sheetWith([yourSet({ helpers: [jo, priya] })]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        expect(screen.getByRole('button', { name: /^Run by/ })).toHaveTextContent('Run byyou, Jo and Priya');
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        await userEvent.click(screen.getByRole('button', { name: '− Remove a collaborator' }));
        const line = screen.getByRole('group', { name: 'Remove which collaborator?' });
        await userEvent.click(within(line).getByRole('button', { name: 'Remove Jo' }));

        expect(await screen.findByText("Removed Jo from Sam's set")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(writes(calls)).toEqual(['DELETE /api/v1/sets/1/helpers/8', 'POST /api/v1/sets/1/helpers']));
    });
});

describe('An old link to one set on a jam', () => {
    it("opens that set's page instead", async () => {
        fakeApi(() => json(200, { data: sheetWith([yourSet()]) }));
        window.history.replaceState(null, '', '/jams/3#set-1');
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(sheetKeys.jam(3), sheetWith([yourSet()]));

        try {
            await renderWithProviders(
                <UndoProvider>
                    <JamSheetView jamId={3} />
                    <Where />
                </UndoProvider>,
                { path: '/jams/3', queryClient },
            );

            await waitFor(() => expect(screen.getByText('At /sets/1')).toBeInTheDocument());
        } finally {
            window.history.replaceState(null, '', '/');
        }
    });
});

describe('Deleting a set', () => {
    it('leaves its page for the jam, and Undo brings it back and opens it again', async () => {
        const calls = fakeApi((call) => {
            if (call.method === 'DELETE') {
                return new Response(null, { status: 204 });
            }

            return json(200, { data: call.method === 'GET' && !call.url.endsWith('/sets/1') ? sheetWith([yourSet()]) : yourSet() });
        });
        await renderSetPage(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: 'Delete set' }));

        expect(await screen.findByText('At /jams/3')).toBeInTheDocument();
        expect(await screen.findByText("Deleted Sam's set")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(await screen.findByText('At /sets/1')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['DELETE /api/v1/sets/1', 'POST /api/v1/sets/1/restore']);
    });
});

describe('Handing a set over', () => {
    it('hands the set to a collaborator after asking, and hands it back on Undo', async () => {
        const calls = fakeApi((call) =>
            json(200, { data: call.method === 'GET' ? sheetWith([yourSet({ helpers: [jo] })]) : yourSet({ owner: jo, helpers: [you] }) }),
        );
        await renderSetPage(sheetWith([yourSet({ helpers: [jo] })]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Hand over to…' }));
        const jos = within(screen.getByRole('group', { name: "Who should run Sam's set?" })).getByRole('button', { name: 'Jo' });
        expect(jos).toHaveAccessibleDescription('Collaborator');
        await userEvent.click(jos);

        const confirm = screen.getByRole('group', { name: "Hand Sam's set to Jo?" });
        expect(confirm).toHaveTextContent('You stay on as a collaborator.');
        expect(writes(calls)).toEqual([]);
        await userEvent.click(within(confirm).getByRole('button', { name: 'Hand over' }));

        expect(await screen.findByText("Jo runs Sam's set now")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([{ person_id: 8 }, { person_id: 7, undo: true }]),
        );
    });

    it('hands it to someone found by name, who goes again on Undo', async () => {
        const lee = { id: 12, name: 'Lee', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;
        const calls = fakeApi((call) => {
            if (new URL(call.url).pathname.endsWith('/people')) {
                return json(200, { data: [you, lee] });
            }

            return json(200, { data: call.method === 'GET' ? sheetWith([yourSet()]) : yourSet({ owner: lee, helpers: [you] }) });
        });
        await renderSetPage(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Hand over to…' }));
        await userEvent.type(screen.getByLabelText('Find someone'), 'Le');
        await userEvent.click(await screen.findByRole('button', { name: 'Lee' }));
        await userEvent.click(screen.getByRole('button', { name: 'Hand over' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));

        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([
                { person_id: 12 },
                { person_id: 7, previous_owner_stays: false, undo: true },
            ]),
        );
    });

    it("doesn't offer handing over to a collaborator", async () => {
        fakeApi(() => json(200, {}));
        await renderSetPage(
            sheetWith([
                yourSet({
                    owner: jo,
                    helpers: [you],
                    abilities: { ...yourSet().abilities, rename: false, manage_helpers: false, hand_over: false, leave: true },
                }),
            ]),
        );

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run by/ }));
        expect(screen.queryByRole('button', { name: 'Hand over to…' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Stop collaborating' })).toBeInTheDocument();
    });
});

describe('Adding a song', () => {
    it('says when a song is already on another set at this jam, and still adds it', async () => {
        const priyas: SheetSet = {
            ...yourSet(),
            id: 2,
            name: "Priya's set",
            owner: jo,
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
                { ...yourSet().songs[0]!, id: 21 },
                {
                    id: 22,
                    song_id: 1050,
                    title: 'Ace of Spades',
                    artist: 'Motörhead',
                    note: null,
                    lyrics_url: '#',
                    tab_url: '#',
                    play_url: '#',
                    played_at: null,
                    is_skipped: false,
                    slots: [],
                },
            ],
        };
        const sheet = sheetWith([yourSet(), priyas]);
        const ace = { id: 1050, title: 'Ace of Spades', artist: 'Motörhead', is_standard: false, parts: ['Vocals', 'Bass', 'Drums'] };
        const calls = fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/songs') && call.method === 'GET') {
                return json(200, { data: [ace], meta: { written_as: null } });
            }

            if (path.endsWith('/songs/deezer') || path.endsWith('/artists')) {
                return json(200, { data: [], meta: { reachable: true } });
            }

            if (call.method === 'POST') {
                return json(200, { data: { ...yourSet(), songs: [...yourSet().songs, { ...priyas.songs[1]!, id: 13 }] } });
            }

            return json(200, { data: sheet });
        });
        await renderSetPage(sheet, 1);

        expect(within(screen.getByRole('article', { name: "Sam's set" })).getByText("Also on Priya's set")).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Ace of');
        const result = await screen.findByRole('button', { name: 'Add Ace of Spades by Motörhead' });
        expect(result).toHaveTextContent("Also on Priya's set");
        await userEvent.click(result);

        expect(await screen.findByText("Added Ace of Spades · also on Priya's set")).toBeInTheDocument();
        expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ song_id: 1050 });
    });

    it('splits "Megadeth - Symphony of Destruction" into the song and who it is by', async () => {
        const sheet = sheetWith([yourSet()]);
        fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/songs') && call.method === 'GET') {
                return json(200, { data: [], meta: { written_as: { title: 'Symphony of Destruction', artist: 'Megadeth' } } });
            }

            if (path.endsWith('/songs/deezer') || path.endsWith('/artists')) {
                return json(200, { data: [], meta: { reachable: true } });
            }

            return json(200, { data: sheet });
        });
        await renderSetPage(sheet);

        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Megadeth - Symphony of Destruction');
        await userEvent.click(await screen.findByRole('button', { name: '+ Add “Symphony of Destruction” by Megadeth to the songbook' }));

        expect(screen.getByLabelText('Song')).toHaveValue('Symphony of Destruction');
        expect(screen.getByLabelText('Artist')).toHaveValue('Megadeth');
    });

    it('offers songs from Deezer under the songbook, and adds one in a tap', async () => {
        const sheet = sheetWith([yourSet()]);
        const symphony = {
            id: 77,
            title: 'Symphony of Destruction',
            artist: 'Megadeth',
            is_standard: false,
            parts: ['Vocals', 'Lead guitar', 'Bass', 'Drums'],
        };
        const calls = fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/songs/deezer')) {
                return json(200, {
                    data: [
                        { deezer_id: '2114406', title: 'Symphony of Destruction', artist: 'Megadeth', album: 'Countdown to Extinction', duration_seconds: 242 },
                    ],
                    meta: { reachable: true },
                });
            }

            if (path.endsWith('/songs') && call.method === 'GET') {
                return json(200, { data: [], meta: { written_as: null } });
            }

            if (path.endsWith('/songs') && call.method === 'POST') {
                return json(path.includes('/sets/') ? 200 : 201, { data: path.includes('/sets/') ? sheet.sets[0] : symphony });
            }

            return json(200, { data: sheet });
        });
        await renderSetPage(sheet);

        const setId = sheet.sets[0]?.id;
        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Megadeth - Symphony');

        expect(await screen.findByText('From Deezer')).toBeInTheDocument();
        expect(screen.getByText('Countdown to Extinction · 4:02')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Add Symphony of Destruction by Megadeth, from Deezer' }));

        await waitFor(() => expect(calls.some((call) => call.method === 'POST' && new URL(call.url).pathname.endsWith(`/sets/${setId}/songs`))).toBe(true));
        expect(calls.find((call) => call.method === 'POST' && new URL(call.url).pathname.endsWith('/songs'))?.body).toEqual({
            title: 'Symphony of Destruction',
            artist: 'Megadeth',
            deezer_id: '2114406',
            duration_seconds: 242,
        });
        expect(calls.find((call) => new URL(call.url).pathname.endsWith(`/sets/${setId}/songs`))?.body).toEqual({ song_id: 77 });
    });

    it("says when Deezer couldn't be reached, and still lets you write a song in", async () => {
        const sheet = sheetWith([yourSet()]);
        fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/songs/deezer')) {
                return json(200, { data: [], meta: { reachable: false } });
            }

            return path.endsWith('/songs') ? json(200, { data: [], meta: { written_as: null } }) : json(200, { data: sheet });
        });
        await renderSetPage(sheet);

        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Raining Blood');

        expect(await screen.findByText("Couldn't reach Deezer, so only the songbook is shown.")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Add “Raining Blood” to the songbook' })).toBeInTheDocument();
    });

    it('suggests the artist when writing a song in', async () => {
        const sheet = sheetWith([yourSet()]);
        fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/artists')) {
                return json(200, {
                    data: [
                        { name: 'Slade', from: 'songbook' },
                        { name: 'Slayer', from: 'deezer' },
                    ],
                    meta: { reachable: true },
                });
            }

            if (path.endsWith('/songs/deezer')) {
                return json(200, { data: [], meta: { reachable: true } });
            }

            return path.endsWith('/songs') ? json(200, { data: [], meta: { written_as: null } }) : json(200, { data: sheet });
        });
        await renderSetPage(sheet);

        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Raining Blood');
        await userEvent.click(await screen.findByRole('button', { name: '+ Add “Raining Blood” to the songbook' }));
        await userEvent.type(screen.getByLabelText('Artist'), 'Sla');
        await userEvent.click(await screen.findByRole('button', { name: 'Slayer, from Deezer' }));

        expect(screen.getByLabelText('Artist')).toHaveValue('Slayer');
    });

    it('ticks a song off as played from its line, and unticks it on Undo', async () => {
        const ticked = yourSet({ abilities: { ...yourSet().abilities, tick_off: true } });
        const server = sheetWith([ticked]);
        const calls = fakeApi((call) => {
            const isPlayed = call.method === 'PUT';
            const set = yourSet({
                abilities: ticked.abilities,
                songs: ticked.songs.map((song) => (song.id === 11 ? { ...song, played_at: isPlayed ? '2027-01-09T21:40:00Z' : null } : song)),
            });

            if (call.method !== 'GET') {
                server.sets = [set];
            }

            return json(200, { data: call.method === 'GET' ? server : set });
        });
        await renderSheet(sheetWith([ticked]));

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        await userEvent.click(within(screen.getByRole('group', { name: 'Valerie: lyrics, tab, play and changes' })).getByRole('button', { name: '✓ Played' }));

        expect(await screen.findByText(/^Played /)).toBeInTheDocument();
        expect(screen.getByText('Valerie ticked off as played')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/set-songs/11/played', 'DELETE /api/v1/set-songs/11/played']));
        await waitFor(() => expect(screen.queryByText(/^Played /)).not.toBeInTheDocument());

        // The song stays open, ready to tick off again.
        expect(screen.getByRole('button', { name: '✓ Played' })).toBeInTheDocument();
    });

    it("doesn't offer ticking off without the ability, but still shows what was played", async () => {
        const played = yourSet({ songs: yourSet().songs.map((song) => ({ ...song, played_at: song.id === 11 ? '2027-01-09T21:40:00Z' : null })) });
        fakeApi(() => json(200, { data: sheetWith([played]) }));
        await renderSheet(sheetWith([played]));

        expect(screen.getByText(/^Played /)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        expect(screen.queryByRole('button', { name: /^(✓ Played|Not played)$/ })).not.toBeInTheDocument();
    });
});

describe("The jam's host or an admin editing someone else's set", () => {
    const priya = { id: 12, name: 'Priya Shah', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;
    const priyasSet = () =>
        yourSet({
            name: "Priya's set",
            owner: priya,
            edit_as: 'admin',
            songs: [
                {
                    ...yourSet().songs[0]!,
                    slots: [
                        {
                            ...slot(1, 'Vocals', jo),
                            abilities: { sign_up: false, swap_to: false, take_name_off: true, ask_to_swap: false, show_interest: false },
                        },
                        slot(2, 'Bass'),
                    ],
                },
            ],
        });

    it('looks like anyone else’s set until they tap Edit at the top, which marks the whole set, and Done ends it', async () => {
        fakeApi(() => json(200, {}));
        await renderSetPage(sheetWith([priyasSet()]));

        expect(screen.queryByText('Editing Priya Shah’s set as admin')).not.toBeInTheDocument();
        // No cog until editing: it's the set's settings, not the way in.
        expect(screen.queryByRole('button', { name: 'Set options' })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Edit Priya Shah’s set as admin' }));

        expect(screen.getByText('Editing Priya Shah’s set as admin')).toBeInTheDocument();
        expect(screen.getByRole('article', { name: "Priya's set" })).toHaveClass('ring-action');
        expect(screen.queryByText(/told/)).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Name and description/ }));
        expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue("Priya's set");

        await userEvent.click(screen.getByRole('button', { name: 'Done editing' }));

        expect(screen.queryByText('Editing Priya Shah’s set as admin')).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Set options' })).not.toBeInTheDocument();
    });

    it('chooses who plays from the cog on the jam, and nothing else, with Manage set › for the rest', async () => {
        fakeApi(() => json(200, {}));
        await renderSheet(sheetWith([{ ...priyasSet(), edit_as: 'host' }]));

        expect(screen.queryByRole('button', { name: "Who's playing bass on Valerie?" })).not.toBeInTheDocument();
        const cog = screen.getByRole('button', { name: "Edit who plays on Priya's set as host" });
        expect(cog).toHaveAttribute('aria-pressed', 'false');

        await userEvent.click(cog);

        expect(screen.getByText('Editing as host')).toBeInTheDocument();
        expect(screen.getByRole('article', { name: "Priya's set" })).toHaveClass('ring-action');
        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        expect(screen.getByRole('group', { name: "Who's playing bass?" })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Jo on vocals, Valerie' }));
        expect(screen.getByRole('button', { name: /^Take Jo off/ })).toBeInTheDocument();
        // The part itself, the songs and the settings stay with Manage set ›.
        expect(screen.queryByRole('button', { name: /^Remove vocals/ })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));
        expect(screen.queryByRole('button', { name: '+ Add a part' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Delete song' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Set options' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: "Manage Priya's set" })).toBeInTheDocument();

        await userEvent.click(cog);

        expect(screen.queryByText('Editing as host')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: "Who's playing bass on Valerie?" })).not.toBeInTheDocument();
    });

    it('features a set with a switch, keeping Options open, and Undo takes it back', async () => {
        const priyas = { ...priyasSet(), id: 2, abilities: { ...priyasSet().abilities, feature: true, aim: false } };
        const featured = { ...priyas, is_featured: true, version: 2 };
        let isFeatured = false;
        const calls = fakeApi((call) => {
            if (call.method === 'PATCH') {
                isFeatured = (call.body as { is_featured: boolean }).is_featured;
            }

            const now = isFeatured ? featured : priyas;

            return json(200, { data: call.method === 'GET' ? sheetWith([yourSet(), now]) : now });
        });
        await renderSetPage(sheetWith([yourSet(), priyas]), 2);

        await userEvent.click(screen.getByRole('button', { name: 'Edit Priya Shah’s set as admin' }));
        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('switch', { name: 'Featured' }));

        expect(await screen.findByText("Featured Priya's set")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('switch', { name: 'Featured' })).toBeChecked());
        expect(screen.getByText('Editing Priya Shah’s set as admin')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PATCH').map((call) => (call.body as { is_featured: boolean }).is_featured)).toEqual([true, false]),
        );
    });

    it('says View set › on a set you have nothing to change on', async () => {
        fakeApi(() => json(200, {}));
        const theirs = yourSet({ owner: jo, abilities: { ...yourSet().abilities, manage: false, rename: false, manage_helpers: false, hand_over: false } });
        await renderSheet(sheetWith([theirs]));

        expect(screen.getByRole('link', { name: "View Sam's set" })).toHaveTextContent('View set');
    });

    it('puts View set › after the songs, as the last row of the open set (agreed 2026-12-29)', async () => {
        fakeApi(() => json(200, {}));
        const theirs = yourSet({ owner: jo, abilities: { ...yourSet().abilities, manage: false, rename: false, manage_helpers: false, hand_over: false } });
        await renderSheet(sheetWith([theirs]));

        const set = screen.getByRole('article', { name: theirs.name });
        const songs = within(set).getAllByRole('listitem');
        const link = within(set).getByRole('link', { name: "View Sam's set" });
        expect(songs.at(-1)!.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('lists a featured set first on the jam without moving it in the running order', async () => {
        fakeApi(() => json(200, {}));
        await renderSheet(sheetWith([yourSet(), { ...priyasSet(), id: 2, is_featured: true }]));

        expect(screen.getAllByRole('article').map((article) => article.getAttribute('aria-label'))).toEqual(["Priya's set", "Sam's set"]);
        expect(within(screen.getByRole('article', { name: "Priya's set" })).getByText('Featured')).toBeInTheDocument();
    });

    it('keeps Feature out of Options for the people running the set', async () => {
        fakeApi(() => json(200, {}));
        await renderSetPage(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        expect(screen.queryByRole('switch', { name: 'Featured' })).not.toBeInTheDocument();
    });

    it('shows no Edit button on a set you run', async () => {
        fakeApi(() => json(200, {}));
        await renderSetPage(sheetWith([yourSet()]));

        expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
    });
});
