import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { renderSetPage } from '@/lib/test/renderSetPage';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot, type SheetSong } from './queries';
import { fakeApi, json, type Call } from './testServer';

type Person = NonNullable<SheetSlot['person']>;

const you: Person = { id: 7, name: 'Sam', kind: 'you', attendance: null, is_here: false };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        abilities: { sign_up: false, swap_to: false, take_name_off: false, ask_to_swap: false },
        ask_to_swap_refusal: null, would_free: [],
    };
}

function song(id: number, title: string, slots: SheetSlot[], playedAt: string | null = null): SheetSong {
    return { id, song_id: 1000 + id, title, artist: 'Someone', note: null, lyrics_url: '#', tab_url: '#', play_url: '#', played_at: playedAt, is_skipped: false, slots };
}

function set(id: number, name: string, songs: SheetSong[]): SheetSet {
    return {
        id,
        version: 1,
        name,
        is_featured: false,
        is_taking_names: true,
        is_taking_names_on_set: true,
        description: null,
        owner: jo,
        helpers: [],
        edit_as: null,
        is_planned: false,
        jam_id: 1,
        abilities: { manage: false, rename: false, manage_helpers: false, hand_over: false, leave: false, tick_off: true, ask_to_play: false, reset_played: false, put_on_jam: false, take_off_jam: false, feature: false },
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
        end_time: null,
        venue: null,
        description: null,
        status: 'in_session',
        is_taking_names: true,
        host: null,
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        going: { count: 0, faces: [] },
        abilities: {
            set_attendance: true, check_in: false, check_in_others: false,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false, reopen_jam: false,
            move_on: true,
            arrange: false, aim: false,
            ...overrides,
        },
        timings: null,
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
        // Agreed 2026-12-24: who's on, then a count of open parts.
        expect(within(strip).getByText('1 open part').closest('p')).toHaveTextContent('Jo on drums · 1 open part');
        // Your song is the next one, so the Then line says it and there's no blue box.
        expect(within(strip).getAllByText("you're on keys")[0]?.closest('p')).toHaveTextContent("Then Valerie · Priya's set · you're on keys");
        expect(within(strip).queryByText(/You're on keys next/)).not.toBeInTheDocument();
        expect(screen.getByRole('article', { name: 'Heavy hour' })).toHaveTextContent('On now');
        expect(screen.getByRole('article', { name: "Priya's set" })).toHaveTextContent('2nd up');
    });

    it('keeps the blue box when your turn is further off, and names the next open part', async () => {
        const sheet = liveSheet();
        sheet.sets[1] = set(2, "Priya's set", [song(20, 'Respect', [slot(5, 'Rhythm guitar', null), slot(6, 'Vocals', null)]), song(21, 'Valerie', [slot(4, 'Keys', you)])]);
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        const strip = screen.getByRole('region', { name: 'Now' });
        expect(within(strip).getByText("You're on keys in 2 songs: Valerie, in Priya's set")).toBeInTheDocument();
        expect(within(strip).getAllByText('rhythm guitar open')[0]?.closest('p')).toHaveTextContent("Then Respect · Priya's set · rhythm guitar open");
        // The running order unfolds with a chevron, like every other drawer.
        expect(within(strip).getByRole('button', { name: 'Running order' })).toHaveAttribute('aria-expanded', 'false');
        // Wide screens list what's coming up with the same words.
        expect(within(within(strip).getByRole('list', { name: 'Coming up' })).getByText('rhythm guitar open')).toBeInTheDocument();
        expect(within(strip).queryByText('Show ▾')).not.toBeInTheDocument();
    });

    it("says your part on the next song even while you're on the one on now", async () => {
        const sheet = liveSheet();
        sheet.sets[0] = set(1, 'Heavy hour', [song(12, 'Paranoid', [slot(2, 'Lead guitar', you), slot(3, 'Bass', null)]), song(13, 'Attack', [slot(7, 'Lead guitar', null), slot(8, 'Rhythm guitar', you)])]);
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        const strip = screen.getByRole('region', { name: 'Now' });
        expect(within(strip).getByText("You're on lead guitar now")).toBeInTheDocument();
        expect(within(strip).getAllByText("you're on rhythm guitar")[0]?.closest('p')).toHaveTextContent("Then Attack · you're on rhythm guitar");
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

    it('ends the set with End set, and puts it back on Undo', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet() }));
        await renderSheet(liveSheet());

        await userEvent.click(screen.getByRole('button', { name: 'End set' }));
        expect(await screen.findByText(/^Ended Heavy hour/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/end-set', 'POST /api/v1/jams/3/tonight/back/12']);
    });

    it("hides Next song from anyone who isn't on stage", async () => {
        fakeApi(() => json(200, { data: liveSheet({ move_on: false }) }));
        await renderSheet(liveSheet({ move_on: false }));

        expect(screen.queryByRole('button', { name: 'Next song →' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'End set' })).not.toBeInTheDocument();
    });

    it.each([
        ['whoever is on stage', true],
        ['everyone else', false],
    ])('links to lyrics and tab for the song on now, for %s', async (_who, canMoveOn) => {
        const sheet = liveSheet({ move_on: canMoveOn });
        const paranoid = sheet.sets[0]!.songs[1]!;
        paranoid.lyrics_url = 'https://genius.com/search?q=Paranoid';
        paranoid.tab_url = 'https://www.songsterr.com/?pattern=Paranoid';
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        const strip = screen.getByRole('region', { name: 'Now' });
        const lyrics = within(strip).getByRole('link', { name: 'Lyrics for Paranoid' });
        const tab = within(strip).getByRole('link', { name: 'Tab for Paranoid' });
        expect(lyrics).toHaveAttribute('href', 'https://genius.com/search?q=Paranoid');
        expect(tab).toHaveAttribute('href', 'https://www.songsterr.com/?pattern=Paranoid');
        expect(lyrics).toHaveAttribute('target', '_blank');
        expect(tab).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('lets the host move a set in the running order without touching the sheet', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet({ arrange: true , aim: false}) }));
        await renderSheet(liveSheet({ arrange: true , aim: false}));

        await userEvent.click(screen.getByRole('button', { name: 'Running order' }));
        const order = screen.getByRole('list', { name: 'Running order' });
        expect(within(order).queryByRole('button', { name: "Move Priya's set up" })).not.toBeInTheDocument();
        await userEvent.click(within(order).getByRole('button', { name: "Priya's set options" }));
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
        // The pair: the plain word first, then the filled button.
        expect(within(finish).getAllByRole('button').map((button) => button.textContent).slice(-2)).toEqual(['Not yet', 'Finish the jam']);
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

    it('jumps to a set on the sheet from the running order, opening it if the night has moved past it', async () => {
        const scrolled = vi.fn();
        Element.prototype.scrollIntoView = scrolled;
        fakeApi(() => json(200, { data: heavyHourPlayed() }));
        await renderSheet(heavyHourPlayed());

        expect(screen.getByRole('button', { name: 'Heavy hour' })).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(screen.getByRole('button', { name: 'Running order' }));
        await userEvent.click(screen.getByRole('button', { name: 'Go to Heavy hour' }));

        await waitFor(() => expect((scrolled.mock.contexts.at(-1) as HTMLElement | undefined)?.id).toBe('set-1'));
        expect(screen.getByRole('button', { name: 'Heavy hour' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('lets the host say a played set was not played after all, and Undo puts it back as it was', async () => {
        const was = {
            set: { played_at: '2027-01-15T21:50:00Z', skipped_at: null },
            songs: [{ id: 11, played_at: '2027-01-15T21:40:00Z', skipped_at: null }],
            running_order: [1, 2],
        };
        const calls = fakeApi((call) =>
            call.url.endsWith('/reset') ? json(200, { data: heavyHourPlayed(), meta: { was } }) : json(200, { data: heavyHourPlayed() }),
        );
        await renderSheet(heavyHourPlayed());

        await userEvent.click(screen.getByRole('button', { name: 'Running order' }));
        await userEvent.click(screen.getByRole('button', { name: 'Heavy hour options' }));
        await userEvent.click(screen.getByRole('button', { name: 'Not played after all' }));
        expect(await screen.findByText('Heavy hour not played after all')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/sets/1/reset', 'POST /api/v1/jams/3/tonight/sets/1/restore']));
        expect(calls.find((call) => call.url.endsWith('/restore'))?.body).toEqual(was);
    });

    it('lets the host or an admin open a finished jam again, with Undo', async () => {
        const finished: JamSheet = { ...heavyHourPlayed(), status: 'finished', tonight: null };
        finished.abilities = { ...finished.abilities, reopen_jam: true };
        const calls = fakeApi((call) => json(200, { data: call.method === 'DELETE' ? { ...finished, status: 'in_session' } : finished }));
        await renderSheet(finished);

        await userEvent.click(screen.getByRole('button', { name: 'Open the jam again' }));
        expect(await screen.findByText('Friday jam is on again')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['DELETE /api/v1/jams/3/tonight/finish', 'POST /api/v1/jams/3/tonight/finish']));
    });

    it('lets an admin say a set was not played after all on a finished jam', async () => {
        const finished: JamSheet = { ...heavyHourPlayed(), status: 'finished', tonight: null };
        const calls = fakeApi(() => json(200, { data: finished, meta: { was: { set: { played_at: null, skipped_at: null }, songs: [], running_order: [] } } }));
        await renderSetPage(finished, 1);

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^PlayedPut it back as not played/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Not played after all' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/sets/1/reset']);
    });
});

/** Heavy hour has been played; Priya's set is on now. The host can reset Heavy hour. */
function heavyHourPlayed(): JamSheet {
    const sheet = liveSheet({ arrange: true , aim: false});
    const [heavy, priyas] = sheet.sets as [SheetSet, SheetSet];
    heavy.abilities = { ...heavy.abilities, reset_played: true };
    heavy.songs = heavy.songs.map((played) => ({ ...played, played_at: '2027-01-15T21:40:00Z' }));
    priyas.abilities = { ...priyas.abilities, reset_played: true };

    return {
        ...sheet,
        timings: null,
        tonight: {
            goes_live_at: '20:00',
            now: { set_id: 2, set_song_id: 21 },
            sets: [
                { set_id: 2, state: 'on_now', place: 1 },
                { set_id: 1, state: 'played', place: null },
            ],
        },
    };
}
