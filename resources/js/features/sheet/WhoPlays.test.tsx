import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot } from './queries';
import { fakeApi, json, type Call } from './testServer';

type Person = NonNullable<SheetSlot['person']>;

const sam: Person = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: null, is_here: false };
const samToOthers: Person = { ...sam, kind: 'someone' };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', photo_url: null, attendance: null, is_here: false };
const priya: Person = { id: 9, name: 'Priya', kind: 'someone', photo_url: null, attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null = null, asks: SheetSlot['asks'] = []): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks,
        swap_asks: [],
        interested: [],
        abilities: { sign_up: person === null, swap_to: false, take_name_off: person !== null, ask_to_swap: false, show_interest: false },
        ask_to_swap_refusal: null,
        would_free: [],
    };
}

function set(slots: SheetSlot[], runsSet = true): SheetSet {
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
        owner: runsSet ? sam : samToOthers,
        helpers: [],
        edit_as: null,
        is_planned: false,
        jam_id: 1,
        abilities: {
            manage: runsSet,
            rename: runsSet,
            manage_helpers: runsSet,
            hand_over: runsSet,
            leave: false,
            tick_off: false,
            ask_to_play: runsSet,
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
                slots,
            },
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
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: priya,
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
                    { person: jo, reason: 'Played it in March', is_interested: true },
                    { person: priya, reason: 'On bass in your last set' },
                ],
            });
        }

        if (url.pathname.endsWith('/people')) {
            return json(200, { data: [{ id: 12, name: 'Dana M', kind: 'someone', photo_url: null, attendance: 'coming', is_here: false }] });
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
    it('starts finding people as the press starts, and holds their place until they arrive', async () => {
        let answerPicks: (response: Response) => void = () => undefined;
        const calls = fakeApi((call) =>
            new URL(call.url).pathname.endsWith('/picks')
                ? new Promise<Response>((resolve) => {
                      answerPicks = resolve;
                  })
                : json(200, { data: sheetWith([set([slot(2, 'Bass')])]) }),
        );
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));
        const bass = screen.getByRole('button', { name: "Who's playing bass on Valerie?" });

        fireEvent.pointerDown(bass);
        await waitFor(() => expect(calls.filter((call) => call.url.endsWith('/slots/2/picks'))).toHaveLength(1));

        await userEvent.click(bass);
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        expect(within(line).getByRole('status', { name: 'Finding people for bass' })).toBeInTheDocument();

        answerPicks(json(200, { data: [{ person: jo, reason: 'Played it in March' }] }));

        expect(await within(line).findByRole('button', { name: 'Jo, Played it in March' })).toBeInTheDocument();
        expect(within(line).queryByRole('status')).not.toBeInTheDocument();
        expect(calls.filter((call) => call.url.endsWith('/slots/2/picks'))).toHaveLength(1);
    });

    it("offers a guest from tonight with the guest tag and only Put on, as they can't be asked (agreed 2026-12-27)", async () => {
        const steve: Person = { id: 40, name: 'Big Steve', kind: 'guest', photo_url: null, attendance: 'coming', is_here: true };
        fakeApi((call) =>
            new URL(call.url).pathname.endsWith('/picks')
                ? json(200, { data: [{ person: steve, reason: 'Bass on Paranoid tonight', frees: null }] })
                : json(200, { data: sheetWith([set([slot(2, 'Bass')])]) }),
        );
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        const row = await within(line).findByRole('button', { name: 'Big Steve, guest, here, Bass on Paranoid tonight' });
        expect(row).toHaveTextContent('guest');
        await userEvent.click(row);

        expect(within(line).getByRole('button', { name: 'Put Big Steve on' })).toBeInTheDocument();
        expect(within(line).queryByRole('button', { name: 'Ask Big Steve' })).not.toBeInTheDocument();
    });

    it('suggests people with why, and asks the one you pick, with Undo', async () => {
        const asked = slot(2, 'Bass', null, [{ id: 40, person: jo, asked_by: sam }]);
        const calls = serve(sheetWith([set([slot(2, 'Bass')])]), (call) => (call.method === 'POST' ? asked : slot(2, 'Bass')));
        await renderSheet(sheetWith([set([slot(2, 'Bass')])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        await userEvent.click(await within(line).findByRole('button', { name: 'Jo, interested, Played it in March' }));
        await userEvent.click(within(line).getByRole('button', { name: 'Ask Jo' }));

        expect(await screen.findByRole('button', { name: 'Asked Jo to play bass on Valerie' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/asks', 'DELETE /api/v1/slot-asks/40']);
        expect(calls.find((call) => call.url.endsWith('/asks'))?.body).toEqual({ person_id: 8 });
    });

    it('running a set, you can say you might play a free part, under the name field (agreed 2027-01-01)', async () => {
        const free = { ...slot(2, 'Bass'), abilities: { ...slot(2, 'Bass').abilities, show_interest: true } };
        const calls = serve(sheetWith([set([free])]), () => ({ ...free, interested: [sam] }));
        await renderSheet(sheetWith([set([free])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        expect(await within(line).findByText('Interested')).toBeInTheDocument();
        await userEvent.click(within(line).getByRole('button', { name: 'I’m interested in bass on Valerie' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/interest']);
        expect(await screen.findByText('You’re interested in bass on Valerie')).toBeInTheDocument();
    });

    it('hides I’m interested while you type a name', async () => {
        const free = { ...slot(2, 'Bass'), abilities: { ...slot(2, 'Bass').abilities, show_interest: true } };
        serve(sheetWith([set([free])]), () => free);
        await renderSheet(sheetWith([set([free])]));

        await userEvent.click(screen.getByRole('button', { name: "Who's playing bass on Valerie?" }));
        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        expect(within(line).getByRole('button', { name: 'I’m interested in bass on Valerie' })).toHaveTextContent('I’m interested in bass');
        await userEvent.type(within(line).getByPlaceholderText('Type a name'), 'Da');

        expect(within(line).queryByRole('button', { name: 'I’m interested in bass on Valerie' })).not.toBeInTheDocument();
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
        const calls = serve(sheetWith([set([slot(2, 'Bass')])]), () =>
            slot(2, 'Bass', { id: 20, name: 'Dave', kind: 'guest', photo_url: null, attendance: null, is_here: false }),
        );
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

describe('a part that clashes with yours', () => {
    const clashing = (): SheetSlot => ({
        ...slot(3, 'Drums'),
        abilities: { sign_up: false, swap_to: true, take_name_off: false, ask_to_swap: false, show_interest: false },
        would_free: [
            { id: 1, part: 'Lead guitar' },
            { id: 2, part: 'Keys' },
        ],
    });
    const yours = () => [slot(1, 'Lead guitar', sam), slot(2, 'Keys', sam), slot(4, 'Vocals', sam)];

    it('says what taking it frees and swaps with one tap, with Undo', async () => {
        const sheet = sheetWith([set([...yours(), clashing()], false)]);
        const calls = fakeApi((call) => {
            if (call.method === 'GET') {
                return json(200, { data: sheet });
            }

            return call.url.endsWith('/swap-back')
                ? json(200, { data: slot(3, 'Drums'), meta: { not_back: ['lead guitar (Jo has it)'] } })
                : json(200, {
                      data: slot(3, 'Drums', sam),
                      meta: {
                          freed: [
                              { id: 1, part: 'Lead guitar' },
                              { id: 2, part: 'Keys' },
                          ],
                      },
                  });
        });
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Swap to drums on Valerie' }));
        const line = screen.getByRole('group', { name: 'Swap to drums?' });
        expect(line).toHaveTextContent("You're on lead guitar and keys for this song. Taking drums will free up those parts for someone else.");
        expect(line).toHaveTextContent("You'd keep vocals.");

        await userEvent.click(within(line).getByRole('button', { name: 'Swap to drums' }));
        expect(await screen.findByText("You're on drums · lead guitar and keys are free")).toBeInTheDocument();
        expect(lastWrite(calls)?.body).toEqual({ version: 1, swap: true });

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(await screen.findByText("Couldn't give back lead guitar (Jo has it)")).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/slots/3/sign-up', 'POST /api/v1/slots/3/swap-back']);
        expect(lastWrite(calls)?.body).toEqual({ version: 1, freed: [1, 2] });
    });

    it('keeps your parts when you say so', async () => {
        const sheet = sheetWith([set([...yours(), clashing()], false)]);
        const calls = serve(sheet, () => slot(3, 'Drums'));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Swap to drums on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Keep my parts' }));

        expect(screen.queryByRole('group', { name: 'Swap to drums?' })).not.toBeInTheDocument();
        expect(writes(calls)).toEqual([]);
    });

    it('running a set: suggests someone on a clashing part and moves them, with Undo', async () => {
        const sheet = sheetWith([set([slot(1, 'Lead guitar', jo), slot(3, 'Drums')])]);
        let current = sheet;
        const calls = fakeApi((call) => {
            const url = new URL(call.url);

            if (url.pathname.endsWith('/picks')) {
                return json(200, { data: [{ person: jo, reason: 'On lead guitar', frees: 'lead guitar' }] });
            }

            if (call.method === 'GET') {
                return json(200, { data: current });
            }

            if (url.pathname.endsWith('/put-on')) {
                current = sheetWith([set([slot(1, 'Lead guitar'), slot(3, 'Drums', jo)])]);
            }

            return url.pathname.endsWith('/swap-back')
                ? json(200, { data: slot(3, 'Drums'), meta: { not_back: [] } })
                : json(200, { data: slot(3, 'Drums', jo), meta: { freed: [{ id: 1, part: 'Lead guitar' }] } });
        });
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: "Who's playing drums on Valerie?" }));
        await userEvent.click(await screen.findByRole('button', { name: 'Jo, On lead guitar, frees lead guitar' }));
        await userEvent.click(screen.getByRole('button', { name: 'Put Jo on' }));

        expect(await screen.findByText("Jo's on drums · lead guitar is free")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/3/put-on', 'POST /api/v1/slots/3/swap-back']);
    });
});

describe('running a set, with a part that clashes with yours', () => {
    it('offers "Swap to drums" in Who\'s playing, which opens the swap line', async () => {
        const drums: SheetSlot = {
            ...slot(3, 'Drums'),
            abilities: { sign_up: false, swap_to: true, take_name_off: false, ask_to_swap: false, show_interest: false },
            would_free: [{ id: 1, part: 'Lead guitar' }],
        };
        const sheet = sheetWith([set([slot(1, 'Lead guitar', sam), drums])]);
        const calls = serve(sheet, () => slot(3, 'Drums', sam));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: "Who's playing drums on Valerie?" }));
        const picker = screen.getByRole('group', { name: "Who's playing drums?" });
        expect(within(picker).queryByRole('button', { name: 'Me' })).not.toBeInTheDocument();
        await userEvent.click(within(picker).getByRole('button', { name: 'Swap to drums' }));

        const line = screen.getByRole('group', { name: 'Swap to drums?' });
        expect(line).toHaveTextContent("You're on lead guitar for this song. Taking drums will free up that part for someone else.");
        await userEvent.click(within(line).getByRole('button', { name: 'Swap to drums' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/3/sign-up']);
        expect(lastWrite(calls)?.body).toEqual({ version: 1, swap: true });
    });
});
