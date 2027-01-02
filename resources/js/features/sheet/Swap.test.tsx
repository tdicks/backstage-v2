import { screen, within } from '@testing-library/react';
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
const joToSelf: Person = { ...jo, kind: 'you' };
const alex: Person = { id: 10, name: 'Alex', kind: 'someone', photo_url: null, attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null, changes: Partial<SheetSlot> = {}): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        interested: [],
        abilities: { sign_up: false, swap_to: false, take_name_off: person?.kind === 'you', ask_to_swap: false, show_interest: false },
        ask_to_swap_refusal: null,
        would_free: [],
        ...changes,
    };
}

const canAsk = { abilities: { sign_up: false, swap_to: false, take_name_off: false, ask_to_swap: true, show_interest: false } };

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

/** A fake API: the sheet on GET, and `onWrite` for everything else. */
function serve(sheet: JamSheet, onWrite: (call: Call) => SheetSlot): Call[] {
    return fakeApi((call) => {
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

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

describe('Asking for a part', () => {
    it("asks Jo for their part from Jo's note, with Undo, and shows a clock while waiting", async () => {
        const bass = slot(2, 'Bass', jo, canAsk);
        const asked = slot(2, 'Bass', jo, { ...canAsk, swap_asks: [{ id: 50, person: sam }] });
        const calls = serve(sheetWith([set([bass], false)]), (call) => (call.method === 'POST' ? asked : bass));
        await renderSheet(sheetWith([set([bass], false)]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on bass, Valerie: ask for bass' }));
        await userEvent.click(within(screen.getByRole('group', { name: "Jo's on bass" })).getByRole('button', { name: 'Ask Jo for bass on Valerie' }));

        expect(await screen.findByText('Asked Jo for bass')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /waiting on an answer to swap/ })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/2/swap-asks', 'DELETE /api/v1/swap-asks/50']);
    });

    it('gives Jo a note per part, and asks for just the one you tap', async () => {
        const calls = serve(sheetWith([set([slot(2, 'Bass', jo, canAsk), slot(3, 'Backing vocals', jo, canAsk)], false)]), () =>
            slot(3, 'Backing vocals', jo, { ...canAsk, swap_asks: [{ id: 51, person: sam }] }),
        );
        await renderSheet(sheetWith([set([slot(2, 'Bass', jo, canAsk), slot(3, 'Backing vocals', jo, canAsk)], false)]));

        expect(screen.getByRole('button', { name: 'Jo on bass, Valerie: ask for bass' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Jo on backing vocals, Valerie: ask for backing vocals' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ask Jo for backing vocals on Valerie' }));

        expect(writes(calls)).toEqual(['POST /api/v1/slots/3/swap-asks']);
    });

    it("says why you can't ask, in the sheet's words", async () => {
        const refused = slot(2, 'Bass', jo, { ask_to_swap_refusal: "You're on drums for this song, which doesn't go with bass." });
        serve(sheetWith([set([refused], false)]), () => refused);
        await renderSheet(sheetWith([set([refused], false)]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on bass, Valerie: ask for bass' }));

        const line = screen.getByRole('group', { name: "Jo's on bass" });
        expect(within(line).getByText("You're on drums for this song, which doesn't go with bass.")).toBeInTheDocument();
        expect(within(line).queryByRole('button', { name: /Ask Jo/ })).not.toBeInTheDocument();
        expect(within(line).getByRole('link', { name: 'Jo' })).toHaveAttribute('href', `/people/${jo.id}`);
    });

    it("leaves someone's note alone when there's nothing to ask", async () => {
        serve(sheetWith([set([slot(2, 'Bass', jo)], false)]), () => slot(2, 'Bass', jo));
        await renderSheet(sheetWith([set([slot(2, 'Bass', jo)], false)]));

        expect(screen.queryByRole('button', { name: /Jo on bass/ })).not.toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Bass, Jo' })).toBeInTheDocument();
    });
});

describe('Answering an ask for your part', () => {
    it('lets the person you choose have it, with Undo to take it back', async () => {
        const asked = slot(2, 'Bass', joToSelf, {
            swap_asks: [
                { id: 50, person: samToOthers },
                { id: 52, person: alex },
            ],
        });
        const calls = serve(sheetWith([set([asked], false)]), (call) => (call.url.endsWith('/take-back') ? asked : slot(2, 'Bass', alex)));
        await renderSheet(sheetWith([set([asked], false)]));

        const note = screen.getByRole('group', { name: 'Bass, Sam & Alex asked for this' });
        await userEvent.click(within(note).getByRole('button', { name: 'Let Alex have bass' }));

        expect(await screen.findByText("Alex's on bass now")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/swap-asks/52/accept', 'POST /api/v1/swap-asks/52/take-back']);
    });

    it('keeps it, with Undo', async () => {
        const asked = slot(2, 'Bass', joToSelf, { swap_asks: [{ id: 50, person: samToOthers }] });
        const calls = serve(sheetWith([set([asked], false)]), (call) => (call.url.endsWith('/restore') ? asked : slot(2, 'Bass', joToSelf)));
        await renderSheet(sheetWith([set([asked], false)]));

        await userEvent.click(within(screen.getByRole('group', { name: 'Bass, Sam asked for this' })).getByRole('button', { name: 'Keep bass' }));
        expect(await screen.findByText('Kept bass on Valerie')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/swap-asks/50/decline', 'POST /api/v1/swap-asks/50/restore']);
    });

    it("shows the set's runner who's asking when they open the part", async () => {
        const asked = slot(2, 'Bass', jo, { swap_asks: [{ id: 50, person: alex }] });
        serve(sheetWith([set([asked])]), () => asked);
        await renderSheet(sheetWith([set([asked])]));

        await userEvent.click(screen.getByRole('button', { name: 'Jo on bass, Valerie, waiting on an answer to swap' }));

        expect(within(screen.getByRole('group', { name: "Jo's on bass" })).getByText('Alex asked Jo for this.')).toBeInTheDocument();
    });
});
