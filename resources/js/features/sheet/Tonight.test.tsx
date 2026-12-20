import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot, type SheetSong } from './queries';
import { fakeApi, json, type Call } from './testServer';

type Person = NonNullable<SheetSlot['person']>;

const you: Person = { id: 7, name: 'Sam', kind: 'you', attendance: null };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', attendance: null };

function slot(id: number, part: string, person: Person | null): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part },
        person,
        asks: [],
        swap_asks: [],
        abilities: { sign_up: false, take_name_off: false, ask_to_swap: false },
        ask_to_swap_refusal: null,
    };
}

function song(id: number, title: string, slots: SheetSlot[], playedAt: string | null = null): SheetSong {
    return { id, title, artist: 'Someone', lyrics_url: '#', tab_url: '#', played_at: playedAt, is_skipped: false, slots };
}

function set(id: number, name: string, songs: SheetSong[]): SheetSet {
    return {
        id,
        version: 1,
        name,
        is_taking_names: true,
        is_taking_names_on_set: true,
        owner: jo,
        helpers: [],
        abilities: { manage: false, rename: false, manage_helpers: false, leave: false, tick_off: true, ask_to_play: false },
        songs,
    };
}

/** Heavy hour is on (Paranoid now, Jo on drums); then Priya's set, where you're on keys. */
function liveSheet(overrides: Partial<JamSheet['abilities']> = {}): JamSheet {
    return {
        id: 3,
        version: 1,
        name: 'Friday jam',
        starts_on: '2027-01-15',
        start_time: '20:00',
        venue: null,
        description: null,
        status: 'in_session',
        is_taking_names: true,
        host: null,
        your_attendance: null,
        abilities: {
            set_attendance: true,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false,
            move_on: true,
            arrange: false,
            ...overrides,
        },
        tonight: {
            goes_live_at: '20:00',
            now: { set_id: 1, set_song_id: 12 },
            sets: [
                { set_id: 1, state: 'on_now', place: 1 },
                { set_id: 2, state: 'to_come', place: 2 },
            ],
        },
        sets: [
            set(1, 'Heavy hour', [
                song(11, 'Enter Sandman', [slot(1, 'Drums', jo)], '2027-01-15T21:40:00Z'),
                song(12, 'Paranoid', [slot(2, 'Drums', jo), slot(3, 'Bass', null)]),
            ]),
            set(2, "Priya's set", [song(21, 'Valerie', [slot(4, 'Keys', you)])]),
        ],
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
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

describe('The Now strip', () => {
    it("shows the song on now, who's on it and when you're up", async () => {
        fakeApi(() => json(200, { data: liveSheet() }));
        await renderSheet(liveSheet());

        const strip = screen.getByRole('region', { name: 'Now' });
        expect(within(strip).getByText('Paranoid')).toBeInTheDocument();
        expect(within(strip).getByText('Jo on drums · bass free')).toBeInTheDocument();
        expect(within(strip).getByText("You're on keys next: Valerie, in Priya's set")).toBeInTheDocument();
        expect(screen.getByRole('article', { name: 'Heavy hour' })).toHaveTextContent('On now');
        expect(screen.getByRole('article', { name: "Priya's set" })).toHaveTextContent('2nd up');
    });

    it('moves on with Next song, and puts it back on Undo', async () => {
        const after = liveSheet();
        after.tonight = { ...after.tonight!, now: { set_id: 2, set_song_id: 21 } };
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? liveSheet() : after }));
        await renderSheet(liveSheet());

        await userEvent.click(screen.getByRole('button', { name: 'Next song →' }));
        expect(await screen.findByText('Paranoid played · Valerie is on')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/next', 'POST /api/v1/jams/3/tonight/back/12']);
        expect(calls.find((call) => call.url.endsWith('/next'))?.body).toEqual({ from: 12 });
    });

    it("hides Next song from anyone who isn't on stage", async () => {
        fakeApi(() => json(200, { data: liveSheet({ move_on: false }) }));
        await renderSheet(liveSheet({ move_on: false }));

        expect(screen.queryByRole('button', { name: 'Next song →' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
    });

    it('lets the host move a set in the running order without touching the sheet', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet({ arrange: true }) }));
        await renderSheet(liveSheet({ arrange: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Running order' }));
        const order = screen.getByRole('list', { name: 'Running order' });
        expect(within(order).queryByRole('button', { name: "Move Priya's set up" })).not.toBeInTheDocument();
        await userEvent.click(within(order).getByRole('button', { name: "Priya's set" }));
        await userEvent.click(screen.getByRole('button', { name: 'Skip tonight' }));

        expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/tonight/sets/2/skipped']);
    });

    it('finishes the jam from the bottom of the sheet, listing what nobody ticked off', async () => {
        const calls = fakeApi((call) =>
            json(200, { data: call.method === 'GET' ? liveSheet({ finish_jam: true }) : { ...liveSheet(), status: 'finished', tonight: null } }),
        );
        await renderSheet(liveSheet({ finish_jam: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Finish the jam' }));
        const finish = screen.getByRole('region', { name: 'Finish the jam' });
        expect(within(finish).getByText('Paranoid')).toBeInTheDocument();
        expect(within(finish).getByText('Valerie')).toBeInTheDocument();
        await userEvent.click(within(finish).getByRole('button', { name: 'Finish the jam' }));

        expect(await screen.findByText('Friday jam finished · the sheet is locked')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/finish']);
    });

    it('shrinks to a slim bar that keeps Next, and remembers that on this device', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet() }));
        await renderSheet(liveSheet());

        await userEvent.click(screen.getByRole('button', { name: 'Hide the Now strip' }));
        expect(screen.queryByRole('region', { name: 'Now' })).not.toBeInTheDocument();
        const bar = screen.getByRole('region', { name: 'Now bar' });
        expect(within(bar).getByText('Paranoid')).toBeInTheDocument();
        expect(window.localStorage.getItem('backstage:now-strip-hidden')).toBe('1');

        await userEvent.click(within(bar).getByRole('button', { name: 'Next →' }));
        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/next']);

        await userEvent.click(within(bar).getByRole('button', { name: 'Show the Now strip' }));
        expect(screen.getByRole('region', { name: 'Now' })).toBeInTheDocument();
        expect(window.localStorage.getItem('backstage:now-strip-hidden')).toBeNull();
    });

    it("shows when you're up on the slim bar for anyone not on stage", async () => {
        window.localStorage.setItem('backstage:now-strip-hidden', '1');
        fakeApi(() => json(200, { data: liveSheet({ move_on: false }) }));
        await renderSheet(liveSheet({ move_on: false }));

        const bar = screen.getByRole('region', { name: 'Now bar' });
        expect(within(bar).getByText('You: next')).toBeInTheDocument();
        expect(within(bar).queryByRole('button', { name: 'Next →' })).not.toBeInTheDocument();
    });
});
