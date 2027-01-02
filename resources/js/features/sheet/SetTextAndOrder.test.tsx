import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { renderSetPage } from '@/lib/test/renderSetPage';
import { fakeApi, json, type Call } from './testServer';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSong } from './queries';
import { moveSong } from './ReorderSongs';

const you = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;

function song(id: number, title: string, overrides: Partial<SheetSong> = {}): SheetSong {
    return {
        id,
        song_id: 1000 + id,
        title,
        artist: 'Someone',
        note: null,
        lyrics_url: '#',
        tab_url: '#',
        play_url: '#',
        played_at: null,
        is_skipped: false,
        slots: [],
        ...overrides,
    };
}

function soulCorner(overrides: Partial<SheetSet> = {}): SheetSet {
    return {
        id: 1,
        version: 1,
        name: 'Soul corner',
        description: null,
        aimed_at: null,
        is_featured: false,
        mark: null,
        free_jam: null,
        is_taking_names: true,
        is_taking_names_on_set: true,
        is_looking_for_performers: false,
        owner: you,
        helpers: [],
        edit_as: null,
        is_planned: false,
        jam_id: 3,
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
        songs: [song(11, 'Valerie'), song(12, 'Respect'), song(13, "Ain't No Sunshine")],
        ...overrides,
    };
}

function sheetWith(set: SheetSet): JamSheet {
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
        sets: [set],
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

const bodies = (calls: Call[], method: string) => calls.filter((call) => call.method === method).map((call) => call.body);

describe('A set’s description', () => {
    it('shows under who runs the set for everyone', async () => {
        fakeApi(() => json(200, {}));
        await renderSheet(
            sheetWith(
                soulCorner({
                    description: 'Mellow soul to warm the room up.',
                    abilities: { ...soulCorner().abilities, manage: false, rename: false, manage_helpers: false },
                }),
            ),
        );

        expect(screen.getByText('Mellow soul to warm the room up.')).toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'What Soul corner is about' })).not.toBeInTheDocument();
    });

    it('is written with its name in Options and saved together with Save, with Options left open', async () => {
        let current = soulCorner();
        const calls = fakeApi((call) => {
            if (call.method === 'PATCH') {
                current = { ...current, ...(call.body as object), version: current.version + 1 };
            }

            return json(200, { data: call.method === 'GET' ? sheetWith(current) : current });
        });
        await renderSetPage(sheetWith(soulCorner()));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Name and descriptionSoul corner · No description/ }));
        expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
        expect(screen.getByText('200 left')).toBeInTheDocument();

        await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), 'Bring your harmonies.');
        expect(screen.getByText('179 left')).toBeInTheDocument();
        const name = screen.getByRole('textbox', { name: 'Name' });
        await userEvent.clear(name);
        await userEvent.type(name, 'Harmony hour');
        // Leaving a box saves nothing.
        await userEvent.tab();
        expect(bodies(calls, 'PATCH')).toEqual([]);
        expect(screen.getByRole('button', { name: /^Name and descriptionNot saved yet/ })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(bodies(calls, 'PATCH')).toEqual([{ version: 1, name: 'Harmony hour', description: 'Bring your harmonies.' }]));
        expect(await screen.findByText('Saved Harmony hour')).toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
        expect(screen.getByRole('group', { name: /options$/ })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(bodies(calls, 'PATCH').at(-1)).toEqual({ version: 2, name: 'Soul corner', description: null }));
    });

    it('keeps what was typed while the row is closed, and Cancel puts back what was saved', async () => {
        const calls = fakeApi(() => json(200, { data: sheetWith(soulCorner()) }));
        await renderSetPage(sheetWith(soulCorner()));

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Name and description/ }));
        await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), 'Mellow');
        await userEvent.click(screen.getByRole('button', { name: /^Name and description/ }));
        await userEvent.click(screen.getByRole('button', { name: /^Name and descriptionNot saved yet/ }));
        expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Mellow');

        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await userEvent.click(screen.getByRole('button', { name: /^Name and descriptionSoul corner · No description/ }));
        expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('');
        expect(bodies(calls, 'PATCH')).toEqual([]);
    });
});

describe('A song’s note', () => {
    it('shows under the song, and is written from its line by the people running the set', async () => {
        const noted = soulCorner({ songs: [song(11, 'Valerie', { note: 'Up-tempo' }), song(12, 'Respect')] });
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith(noted) : noted }));
        await renderSheet(sheetWith(noted));

        expect(screen.getByText('Up-tempo')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /Respect/ }));
        expect(screen.queryByRole('button', { name: 'Move up' })).not.toBeInTheDocument();
        await userEvent.type(screen.getByRole('textbox', { name: 'Note on Respect' }), 'Key of C{Enter}');

        await waitFor(() => expect(bodies(calls, 'PATCH')).toEqual([{ note: 'Key of C' }]));
    });
});

describe('Reorder songs', () => {
    it('opens inside its row in Options, saves each move, and puts the whole order back on Undo', async () => {
        let set = soulCorner();
        const calls = fakeApi((call) => {
            if (call.method === 'PUT') {
                const ids = (call.body as { set_song_ids: number[] }).set_song_ids;
                set = { ...set, songs: ids.map((id) => set.songs.find((candidate) => candidate.id === id)!) };
            }

            return json(200, { data: call.method === 'GET' ? sheetWith(set) : set });
        });
        await renderSetPage(sheetWith(set));
        const options = () => screen.getByRole('group', { name: 'Soul corner options' });

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Song order/ }));

        const order = within(options()).getByRole('group', { name: 'Song order of Soul corner' });
        expect(within(order).getByRole('button', { name: 'Move Valerie up' })).toBeDisabled();
        await userEvent.click(within(order).getByRole('button', { name: "Move Ain't No Sunshine up" }));
        await waitFor(() => expect(bodies(calls, 'PUT')).toEqual([{ set_song_ids: [11, 13, 12] }]));
        expect(await screen.findByText("Moved Ain't No Sunshine up")).toBeInTheDocument();

        // Still open, with the rest of Options.
        expect(within(options()).getByRole('group', { name: 'Song order of Soul corner' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(bodies(calls, 'PUT')).toEqual([{ set_song_ids: [11, 13, 12] }, { set_song_ids: [11, 12, 13], undo: true }]));
    });

    it('keeps songs already played where they are', () => {
        const songs = [song(11, 'Valerie', { played_at: '2027-01-09T20:00:00Z' }), song(12, 'Respect'), song(13, 'Sunshine')];

        expect(moveSong(songs, 1, 0)).toBeNull();
        expect(moveSong(songs, 0, 1)).toBeNull();
        expect(moveSong(songs, 2, 1)?.map((moved) => moved.id)).toEqual([11, 13, 12]);
    });
});
