import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot } from './queries';
import { fakeApi, json, type Call } from './testServer';

type Person = NonNullable<SheetSlot['person']>;

const sam: Person = { id: 7, name: 'Sam', kind: 'you', attendance: null, is_here: false };
const samToOthers: Person = { ...sam, kind: 'someone' };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', attendance: null, is_here: false };
const priya: Person = { id: 9, name: 'Priya', kind: 'someone', attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null = null, asks: SheetSlot['asks'] = []): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part },
        person,
        asks,
        swap_asks: [],
        abilities: { sign_up: person === null, take_name_off: person !== null, ask_to_swap: false },
        ask_to_swap_refusal: null,
    };
}

function set(slots: SheetSlot[], runsSet = true): SheetSet {
    return {
        id: 1,
        version: 1,
        name: "Sam's set",
        is_taking_names: true,
        is_taking_names_on_set: true,
        owner: runsSet ? sam : samToOthers,
        helpers: [],
        abilities: { manage: runsSet, rename: runsSet, manage_helpers: runsSet, leave: false, tick_off: false, ask_to_play: runsSet, reset_played: false },
        songs: [
            { id: 11, song_id: 1011, title: 'Valerie', artist: 'Amy Winehouse', lyrics_url: '#', tab_url: '#', played_at: null, is_skipped: false, slots },
        ],
    };
}

function sheetWith(sets: SheetSet[]): JamSheet {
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
        host: priya,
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
        sets,
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

/** A fake API: the sheet on GET, quick picks and member search, and `onWrite` for everything else. */
function serve(sheet: JamSheet, onWrite: (call: Call) => SheetSlot): Call[] {
    return fakeApi((call) => {
        const url = new URL(call.url);

        if (url.pathname.endsWith('/picks')) {
            return json(200, {
                data: [
                    { person: jo, reason: 'Played it in March' },
                    { person: priya, reason: 'On bass in your last set' },
                ],
            });
        }

        if (url.pathname.endsWith('/people')) {
            return json(200, { data: [{ id: 12, name: 'Dana M', kind: 'someone', attendance: 'coming', is_here: false }] });
        }

        if (call.method === 'GET') {
            return json(200, { data: sheet });
        }

        const changed = onWrite(call);
        for (const song of sheet.sets.flatMap((candidate) => candidate.songs)) {
            song.slots = song.slots.map((existing) => (existing.id === changed.id ? changed : existing));
        }

        return json(200, { data: changed });
    });
}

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

const lastWrite = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').at(-1);
const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

describe("Who's playing?", () => {
    it('suggests people with why, and asks the one you pick, with Undo', async () => {
        const asked = slot(2, 'Bass', null, [{ id: 40, person: jo, asked_by: sam }]);
        const calls = serve(sheetWith([set([slot(2, 'Bass')])]), (call) => (call.method === 'POST' ? asked : slot(2, 'Bass')));
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        await userEvent.click(await within(line).findByRole('button', { name: 'Jo, Played it in March' }));
        await userEvent.click(within(line).getByRole('button', { name: 'Ask Jo' }));

        expect(await screen.findByRole('button', { name: 'Asked Jo to play bass on Valerie' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/asks', 'DELETE /api/v1/slot-asks/40']);
        expect(calls.find((call) => call.url.endsWith('/asks'))?.body).toEqual({ person_id: 8 });
    });

    it('puts someone straight on when it was agreed in person', async () => {
        const calls = serve(sheetWith([set([slot(2, 'Bass')])]), () => slot(2, 'Bass', priya));
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        await userEvent.click(await screen.findByRole('button', { name: 'Priya, On bass in your last set' }));
        await userEvent.click(screen.getByRole('button', { name: 'Put Priya on' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/put-on']);
        expect(lastWrite(calls)?.body).toEqual({ version: 1, person_id: 9 });
    });

    it('only offers putting someone on once nobody can be asked (an admin after the jam)', async () => {
        const finished = set([slot(2, 'Bass')]);
        finished.abilities = { ...finished.abilities, ask_to_play: false };
        serve(sheetWith([finished]), () => slot(2, 'Bass', priya));
        await renderSheet(sheetWith([finished]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        await userEvent.click(await screen.findByRole('button', { name: 'Priya, On bass in your last set' }));

        expect(screen.getByRole('button', { name: 'Put Priya on' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Ask Priya' })).not.toBeInTheDocument();
    });

    it('finds members by name, saying if they are going, or writes a guest in', async () => {
        const calls = serve(sheetWith([set([slot(2, 'Bass')])]), () => slot(2, 'Bass', { id: 20, name: 'Dave', kind: 'guest', attendance: null, is_here: false }));
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        await userEvent.type(screen.getByRole('textbox', { name: 'Type a name' }), 'Da');

        expect(await screen.findByRole('button', { name: 'Dana M, Member · Going' })).toBeInTheDocument();
        expect(calls.find((call) => call.url.includes('/people'))?.url).toContain('jam=3');

        await userEvent.click(screen.getByRole('button', { name: '+ Write in “Da” as a guest' }));
        expect(lastWrite(calls)?.body).toEqual({ version: 1, guest_name: 'Da' });
    });

    it('shows a held part and stops asking one person, with Undo', async () => {
        const held = slot(2, 'Bass', null, [
            { id: 40, person: jo, asked_by: sam },
            { id: 41, person: priya, asked_by: sam },
        ]);
        const calls = serve(sheetWith([set([held])]), () => held);
        await renderSheet(sheetWith([set([held])]));

        await userEvent.click(screen.getByRole('button', { name: 'Asked Jo & Priya to play bass on Valerie' }));
        const line = screen.getByRole('group', { name: 'Waiting on Jo or Priya for bass' });
        await userEvent.click(within(line).getByRole('button', { name: 'Stop asking Jo' }));
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['DELETE /api/v1/slot-asks/40', 'POST /api/v1/slot-asks/40/restore']);
    });

    it('takes someone off a part on your set, and puts them back on Undo', async () => {
        const calls = serve(sheetWith([set([slot(2, 'Bass', jo)])]), (call) => (call.url.endsWith('take-name-off') ? slot(2, 'Bass') : slot(2, 'Bass', jo)));
        await renderSheet(sheetWith([set([slot(2, 'Bass', jo)])]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on bass, Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take Jo off' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/take-name-off', 'POST /api/v1/slots/2/put-on']);
        expect(lastWrite(calls)?.body).toEqual({ version: 1, person_id: 8 });
    });

    it('lets the person asked say they are in', async () => {
        const askedYou = slot(2, 'Bass', null, [{ id: 40, person: sam, asked_by: priya }]);
        const calls = serve(sheetWith([set([askedYou], false)]), () => slot(2, 'Bass', sam));
        await renderSheet(sheetWith([set([askedYou], false)]));

        const note = screen.getByRole('group', { name: 'Bass, Priya asked you' });
        await userEvent.click(within(note).getByRole('button', { name: "I'm in" }));

        expect(writes(calls)).toEqual(['POST /api/v1/slot-asks/40/accept']);
        expect(await screen.findByText("You're on bass for Valerie")).toBeInTheDocument();
    });

    it('shows everyone else that a part is held, without a way in', async () => {
        serve(sheetWith([set([slot(2, 'Bass', null, [{ id: 40, person: jo, asked_by: samToOthers }])], false)]), () => slot(2, 'Bass'));
        await renderSheet(sheetWith([set([slot(2, 'Bass', null, [{ id: 40, person: jo, asked_by: samToOthers }])], false)]));

        expect(screen.getByText('Asked Jo')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /bass/i })).not.toBeInTheDocument();
    });
});
