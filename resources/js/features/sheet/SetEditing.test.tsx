import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from './testServer';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot } from './queries';

const you = { id: 7, name: 'Sam', kind: 'you', attendance: null } as const;
const jo = { id: 8, name: 'Jo', kind: 'someone', attendance: null } as const;

function slot(id: number, part: string, person: SheetSlot['person'] = null): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part },
        person,
        asks: [],
        swap_asks: [],
        abilities: { sign_up: person === null, take_name_off: person?.kind === 'you', ask_to_swap: false },
        ask_to_swap_refusal: null,
    };
}

function yourSet(overrides: Partial<SheetSet> = {}): SheetSet {
    return {
        id: 1,
        version: 1,
        name: "Sam's set",
        is_taking_names: true,
        is_taking_names_on_set: true,
        owner: you,
        helpers: [],
        abilities: { manage: true, rename: true, manage_helpers: true, leave: false },
        songs: [
            {
                id: 11,
                title: 'Valerie',
                artist: 'Amy Winehouse',
                lyrics_url: 'https://genius.com/search?q=Valerie%20Amy%20Winehouse',
                tab_url: 'https://www.songsterr.com/?pattern=Valerie%20Amy%20Winehouse',
                slots: [slot(1, 'Vocals', jo), slot(2, 'Bass')],
            },
            { id: 12, title: 'Superstition', artist: 'Stevie Wonder', lyrics_url: '#', tab_url: '#', slots: [] },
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
        venue: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: { id: 9, name: 'Lee', kind: 'someone', attendance: null },
        your_attendance: null,
        abilities: { set_attendance: true, update: false, delete: false, start_set: startSet },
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

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

describe('Starting and running a set', () => {
    it('starts a new set with your name on it, ready to rename, and rubs it out on Undo', async () => {
        const started = yourSet({ id: 5, songs: [] });
        const sheet = sheetWith([]);
        const calls = fakeApi((call) => {
            if (call.method === 'POST' && call.url.endsWith('/jams/3/sets')) {
                sheet.sets = [started];

                return json(201, { data: started });
            }

            return call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { data: sheet });
        });
        await renderSheet(sheetWith([]));

        await userEvent.click(screen.getByRole('button', { name: '+ Start a new set' }));

        const name = await screen.findByRole('textbox', { name: 'Set name' });
        expect(name).toHaveValue("Sam's set");
        expect(name).toHaveFocus();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/sets', 'DELETE /api/v1/sets/5']);
    });

    it('only offers a new set when you can start one', async () => {
        fakeApi(() => json(200, { data: sheetWith([], false) }));
        await renderSheet(sheetWith([], false));

        expect(screen.queryByRole('button', { name: '+ Start a new set' })).not.toBeInTheDocument();
    });

    it('opens a song for lyrics and tab, and lets the people running it move or rub it out', async () => {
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
        const line = screen.getByRole('group', { name: 'Valerie: lyrics, tab and changes' });
        expect(within(line).getByRole('link', { name: /Lyrics/ })).toHaveAttribute('href', 'https://genius.com/search?q=Valerie%20Amy%20Winehouse');
        expect(within(line).getByRole('link', { name: /Tab/ })).toHaveAttribute('href', 'https://www.songsterr.com/?pattern=Valerie%20Amy%20Winehouse');
        expect(within(line).queryByRole('button', { name: 'Move up' })).not.toBeInTheDocument();

        await userEvent.click(within(line).getByRole('button', { name: 'Rub out song' }));
        expect(screen.queryByText('Valerie')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(writes(calls)).toEqual(['DELETE /api/v1/set-songs/11', 'POST /api/v1/set-songs/11/restore']);
    });

    it('shows only lyrics and tab on a set someone else runs', async () => {
        const theirs = yourSet({ owner: jo, abilities: { manage: false, rename: false, manage_helpers: false, leave: false } });
        fakeApi(() => json(200, { data: sheetWith([theirs]) }));
        await renderSheet(sheetWith([theirs]));

        await userEvent.click(screen.getByRole('button', { name: /^Valerie/ }));

        const line = screen.getByRole('group', { name: 'Valerie: lyrics and tab' });
        expect(within(line).queryByRole('button', { name: 'Rub out song' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '+ Add a song' })).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox', { name: 'Set name' })).not.toBeInTheDocument();
    });

    it("rubs out a part someone's on, from the set you run", async () => {
        const calls = fakeApi((call) => (call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { data: sheetWith([yourSet()]) })));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on vocals, Valerie' }));
        const line = screen.getByRole('group', { name: "Jo's on vocals" });
        await userEvent.click(within(line).getByRole('button', { name: 'Rub out vocals' }));

        expect(writes(calls)).toEqual(['DELETE /api/v1/slots/1']);
    });

    it('asks who is playing a free part, and signs you up on Me', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([yourSet()]) : slot(2, 'Bass', you) }));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        await userEvent.click(within(screen.getByRole('group', { name: "Who's playing bass?" })).getByRole('button', { name: 'Me' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/sign-up']);
    });

    it('closes sign-ups on the set, with Undo', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([yourSet()]) : yourSet({ is_taking_names_on_set: false }) }));
        await renderSheet(sheetWith([yourSet()]));

        await userEvent.click(screen.getByRole('button', { name: 'Close sign-ups' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));

        expect(calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([
            { version: 1, is_taking_names: false },
            { version: 1, is_taking_names: true },
        ]);
    });

    it('lets a helper leave, but not rename the set or choose helpers', async () => {
        const helped = yourSet({
            owner: jo,
            helpers: [you],
            abilities: { manage: true, rename: false, manage_helpers: false, leave: true },
        });
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheetWith([helped]) : helped }));
        await renderSheet(sheetWith([helped]));

        expect(screen.queryByRole('textbox', { name: 'Set name' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '+ Run it with someone' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Add a song' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Leave this set' }));

        expect(writes(calls)).toEqual(['DELETE /api/v1/sets/1/helpers/7']);
    });
});

describe('Adding a song', () => {
    it('splits "Megadeth - Symphony of Destruction" into the song and who it is by', async () => {
        const sheet = sheetWith([yourSet()]);
        fakeApi((call) =>
            new URL(call.url).pathname.endsWith('/songs') && call.method === 'GET'
                ? json(200, { data: [], meta: { written_as: { title: 'Symphony of Destruction', artist: 'Megadeth' } } })
                : json(200, { data: sheet }),
        );
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: '+ Add a song' }));
        await userEvent.type(screen.getByLabelText('Add a song'), 'Megadeth - Symphony of Destruction');
        await userEvent.click(await screen.findByRole('button', { name: '+ Add “Symphony of Destruction” by Megadeth to the songbook' }));

        expect(screen.getByLabelText('Song')).toHaveValue('Symphony of Destruction');
        expect(screen.getByLabelText("Who's it by")).toHaveValue('Megadeth');
    });
});
