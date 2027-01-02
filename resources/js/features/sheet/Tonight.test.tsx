import { useRouterState } from '@tanstack/react-router';
import { roundToFiveMinutes } from '@/components/FiveMinuteTime';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { renderSetPage } from '@/lib/test/renderSetPage';
import { JamSheetView } from './JamSheetView';
import { LiveCorner, LiveLayer, useLiveJams } from './LiveView';
import { sheetKeys, type JamSheet, type SheetSet, type SheetSlot, type SheetSong } from './queries';
import {
    aimInWords,
    finishInWords,
    freeJamLength,
    freeJamTimeLeft,
    liveInWords,
    minutesInWords,
    needsOf,
    needsSummary,
    goingWord,
    openByPart,
    placeInWords,
    readiness,
    setStatus,
    type SetTiming,
} from './tonight';
import { fakeApi, json, type Call } from './testServer';

type Person = NonNullable<SheetSlot['person']>;

const you: Person = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: null, is_here: false };
const jo: Person = { id: 8, name: 'Jo', kind: 'someone', photo_url: null, attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        interested: [],
        abilities: { sign_up: false, swap_to: false, take_name_off: false, ask_to_swap: false, show_interest: false },
        ask_to_swap_refusal: null,
        would_free: [],
    };
}

function song(id: number, title: string, slots: SheetSlot[], playedAt: string | null = null): SheetSong {
    return {
        id,
        song_id: 1000 + id,
        title,
        artist: 'Someone',
        note: null,
        lyrics_url: '#',
        tab_url: '#',
        play_url: '#',
        played_at: playedAt,
        is_skipped: false,
        slots,
    };
}

function set(id: number, name: string, songs: SheetSong[]): SheetSet {
    return {
        id,
        version: 1,
        name,
        aimed_at: null,
        is_featured: false,
        mark: null,
        free_jam: null,
        is_taking_names: true,
        is_taking_names_on_set: true,
        is_looking_for_performers: false,
        description: null,
        owner: jo,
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
            tick_off: true,
            ask_to_play: false,
            reset_played: false,
            put_on_jam: false,
            take_off_jam: false,
            feature: false,
            aim: false,
            look_for_performers: false,
        },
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
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'in_session',
        is_taking_names: true,
        host: null,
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
            move_on: true,
            arrange: false,
            plan: false,
            aim: false,
            ...overrides,
        },
        timings: null,
        plan: null,
        answers: null,
        tonight: {
            goes_live_at: '20:00',
            is_due: false,
            now: { set_id: 1, set_song_id: 12, since: '2026-12-25T20:00:00+00:00' },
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

    // The full-screen running order sits outside the page, as in the app layout.
    await renderWithProviders(
        <UndoProvider>
            <JamSheetView jamId={sheet.id} />
            <LiveLayer />
        </UndoProvider>,
        { queryClient },
    );
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

/** Opens the run sheet (or running order) from the jam page's line and gives its top. */
async function openView() {
    await userEvent.click(within(screen.getAllByRole('region', { name: /^(Now|Tonight)$/ })[0]!).getByRole('button', { name: /^(Run sheet|Running order)$/ }));
    return within(await screen.findByRole('dialog')).getByRole('region', { name: /^(Now|Tonight)$/ });
}

/** The live sheet with a song still to come after Paranoid in Heavy hour, so Next song shows rather than End set. */
function liveSheetWithMoreToCome(overrides: Partial<JamSheet['abilities']> = {}): JamSheet {
    const sheet = liveSheet(overrides);
    sheet.sets[0]!.songs.push(song(14, 'Iron Man', [slot(9, 'Drums', jo)]));
    return sheet;
}

describe("The host's pen (agreed 2026-12-25)", () => {
    it('shows marks only on the jam page while the jam is on: songs are ticked off in the run sheet (agreed 2026-12-25)', async () => {
        await renderSheet(liveSheetWithMoreToCome({ arrange: true, plan: true }));

        expect(screen.queryByRole('button', { name: /^(Tick off|Untick) / })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Enter Sandman' }).closest('li')).toHaveTextContent('Played');
        expect(screen.getByRole('heading', { name: 'Paranoid' }).closest('li')).toHaveTextContent('NOW');
    });

    it("gives no tick circles to people who can't tick songs off, and keeps played songs' parts showing", async () => {
        const sheet = liveSheet();
        sheet.sets.forEach((each) => (each.abilities.tick_off = false));
        await renderSheet(sheet);

        expect(screen.queryByRole('button', { name: /^(Tick off|Untick) / })).not.toBeInTheDocument();
        const played = screen.getByRole('heading', { name: 'Enter Sandman' }).closest('li')!;
        expect(within(played).getByText('Drums')).toBeInTheDocument();
    });

    it('adds the song on now to the line under the jam name', async () => {
        await renderSheet(liveSheet());

        expect(screen.getByRole('button', { name: 'Paranoid ›' })).toBeInTheDocument();
    });
});

describe('The Now strip', () => {
    it('shows members one line on the jam page: the set on now, and nothing about what comes after it (user decision 2027-01-01)', async () => {
        fakeApi(() => json(200, { data: liveSheet({ move_on: false }) }));
        await renderSheet(liveSheet({ move_on: false }));

        // Sam is on keys in Priya's set, after Heavy hour: the order can change until the host starts it.
        const line = screen.getByRole('region', { name: 'Now' });
        expect(line).toHaveTextContent(/^Heavy hour1 of 2$/);
        expect(within(line).queryByRole('button')).not.toBeInTheDocument();
        expect(screen.getByRole('article', { name: 'Heavy hour' })).toHaveTextContent('On now');
        expect(screen.getByRole('article', { name: "Priya's set" })).not.toHaveTextContent('2nd up');
    });

    it('tells members when they are up within the set on stage', async () => {
        const sheet = liveSheet({ move_on: false });
        sheet.sets[0]!.songs.push(song(14, 'Iron Man', [slot(9, 'Keys', you)]));
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent("Heavy hour1 of 3 · You're up next");
    });

    it('says Run sheet for the host and admins, and the last set is the last set', async () => {
        const sheet = liveSheet({ arrange: true, plan: true });
        sheet.tonight = {
            ...sheet.tonight!,
            sets: [
                { set_id: 1, state: 'on_now', place: 1 },
                { set_id: 2, state: 'played', place: null },
            ],
        };
        await renderSheet(sheet);

        expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent('Heavy hour1 of 2 · last setRun sheet');
    });

    it('keeps the blue box in the run sheet when your turn is further off', async () => {
        const sheet = liveSheet({ arrange: true, plan: true });
        sheet.sets[1] = set(2, "Priya's set", [
            song(20, 'Respect', [slot(5, 'Rhythm guitar', null), slot(6, 'Vocals', null)]),
            song(21, 'Valerie', [slot(4, 'Keys', you)]),
        ]);
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent("You're on in 2 songs");
        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        expect(within(await screen.findByRole('dialog')).getByText("You're on keys in 2 songs: Valerie, in Priya's set")).toBeInTheDocument();
    });

    it('starts a set from the run sheet, stays on it, and adds songs there (agreed 2026-12-27)', async () => {
        const sheet = liveSheetWithMoreToCome({ arrange: true, plan: true, start_set: true });
        const started = set(5, 'Soul corner', []);
        const ace = { id: 1050, title: 'Ace of Spades', artist: 'Motörhead', is_standard: false, parts: ['Vocals', 'Bass', 'Drums'] };
        const calls = fakeApi((call) => {
            const path = new URL(call.url).pathname;

            if (path.endsWith('/songs') && call.method === 'GET') {
                return json(200, { data: [ace], meta: { written_as: null } });
            }

            if (path.endsWith('/songs/deezer') || path.endsWith('/artists')) {
                return json(200, { data: [], meta: { reachable: true } });
            }

            if (call.method === 'POST' && path.endsWith('/jams/3/sets')) {
                sheet.sets.push(started);
                sheet.tonight!.sets.push({ set_id: 5, state: 'to_come', place: 3 });

                return json(201, { data: started });
            }

            if (call.method === 'POST' && path.endsWith('/sets/5/songs')) {
                started.songs.push(song(30, 'Ace of Spades', []));

                return json(200, { data: started });
            }

            return json(200, { data: sheet });
        });
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        await userEvent.click(within(view).getByRole('button', { name: '+ Start a new set' }));
        await userEvent.type(within(view).getByRole('textbox', { name: 'Set name' }), 'Soul corner{Enter}');

        expect(await screen.findByText('Started Soul corner')).toBeInTheDocument();
        const songs = await within(view).findByRole('region', { name: 'Songs in Soul corner' });
        expect(screen.getByRole('dialog', { name: 'Run sheet' })).toBeInTheDocument();
        // It opens in its place in the order, not as a card below it (agreed 2026-12-27).
        expect(within(view).getByRole('list', { name: 'Running order' })).toContainElement(songs);
        expect(songs).toHaveTextContent('No songs yet.');

        await userEvent.type(within(songs).getByLabelText('Add a song'), 'Ace of');
        await userEvent.click(await within(songs).findByRole('button', { name: 'Add Ace of Spades by Motörhead' }));
        expect(await screen.findByText('Added Ace of Spades')).toBeInTheDocument();

        await userEvent.click(within(songs).getByRole('button', { name: 'Done' }));
        expect(within(view).getByRole('button', { name: '+ Start a new set' })).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/sets', 'POST /api/v1/sets/5/songs']);
    });

    it('lays the run sheet out as Stage, Order and People, with who is on songs to come and not here first (agreed 2026-12-27)', async () => {
        const sheet = liveSheetWithMoreToCome({ arrange: true, plan: true, check_in_others: true, write_in_guest: false, finish_jam: true });
        sheet.door = { here: [{ person: { ...you, is_here: true }, at: '19:40' }], going: [jo] };
        sheet.sets
            .flatMap((each) => each.songs)
            .flatMap((each) => each.slots)
            .forEach((each) => {
                if (each.person?.kind === 'you') {
                    each.person = { ...each.person, is_here: true };
                }
            });
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        const jumps = within(view).getByRole('navigation', { name: 'Jump to' });
        expect(
            within(jumps)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['Stage', 'Order · 1', 'People\u00a0·\u00a01 missing']);

        const people = within(view).getByRole('region', { name: "Who's here" });
        const missing = within(people).getByRole('list', { name: 'On songs to play, not here yet · 1' });
        expect(missing).toHaveTextContent('Jo');
        expect(missing).toHaveTextContent('drums on Paranoid, Iron Man');
        expect(within(people).getByRole('list', { name: 'Here' })).toHaveTextContent('You');
        expect(within(people).getByRole('button', { name: '+ Check someone in' })).toBeInTheDocument();
        expect(within(view).getAllByRole('button', { name: 'Finish the jam' })).toHaveLength(1);
    });

    it("manages a song's parts from the run sheet, as on the sheet, on any set (agreed 2026-12-27)", async () => {
        const sheet = liveSheetWithMoreToCome({ arrange: true, plan: true });
        sheet.sets.forEach((each) => (each.abilities.manage = true));
        const calls = fakeApi((call) => (call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { data: sheet })));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        await userEvent.click(within(view).getByRole('button', { name: 'Paranoid: parts' }));
        await userEvent.click(within(view).getByRole('button', { name: '− Remove a part' }));
        await userEvent.click(within(view).getByRole('button', { name: 'Remove bass' }));
        expect(await screen.findByText('Removed bass from Paranoid')).toBeInTheDocument();

        // A set still to come too: unfold it, then its song.
        await userEvent.click(within(within(view).getByRole('list', { name: 'Running order' })).getByRole('button', { name: "Priya's set" }));
        await userEvent.click(within(view).getByRole('button', { name: 'Valerie: parts' }));
        // Paranoid's is still open too: each song unfolds on its own.
        expect(within(view).getAllByRole('button', { name: '+ Add a part' })).toHaveLength(2);
        expect(within(view).getByRole('group', { name: 'Valerie: lyrics, tab, play and changes' })).toBeInTheDocument();

        await waitFor(() => expect(writes(calls)).toEqual(['DELETE /api/v1/slots/3']));
    });

    it('ticks off the song on now with the big button in the run sheet, and Undo takes the tick off (agreed 2026-12-25)', async () => {
        const sheet = liveSheetWithMoreToCome({ arrange: true, plan: true });
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheet : sheet.sets[0] }));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        await userEvent.click(within(view).getByRole('button', { name: '✓ Paranoid played' }));
        expect(await screen.findByText('Paranoid ticked off as played')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/set-songs/12/played', 'DELETE /api/v1/set-songs/12/played']));
    });

    it('shows the set on now in the run sheet with a tick circle per song, and no Next song, Skip or End set (agreed 2026-12-25)', async () => {
        const sheet = liveSheetWithMoreToCome({ arrange: true, plan: true });
        const calls = fakeApi((call) => json(200, { data: call.method === 'GET' ? sheet : sheet.sets[0] }));
        await renderSheet(sheet);

        expect(screen.queryByRole('button', { name: 'Next song →' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        const onNow = within(view).getByRole('region', { name: 'On stage: Heavy hour' });
        const songs = within(onNow).getByRole('list', { name: 'Songs in Heavy hour' });
        expect(
            within(songs)
                .getAllByRole('listitem')
                .map((item) => item.textContent),
        ).toEqual([
            expect.stringContaining('Enter Sandman'),
            expect.stringMatching(/ParanoidNOWJo drums \(not in yet\)Needsbass/),
            expect.stringContaining('Iron Man'),
        ]);
        expect(within(songs).getByRole('button', { name: 'Untick Enter Sandman' })).toHaveAttribute('aria-pressed', 'true');
        for (const gone of ['Next song →', 'Skip', 'End set']) {
            expect(within(view).queryByRole('button', { name: gone })).not.toBeInTheDocument();
        }

        await userEvent.click(within(songs).getByRole('button', { name: 'Tick off Iron Man' }));
        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/set-songs/14/played']));
        // What to call out on the rest of the set.
        // What to call out, by part (agreed 2026-12-25): what goes on the mic.
        expect(within(onNow).getByRole('group', { name: 'What Heavy hour needs' })).toHaveTextContent('Bass: Paranoid');
    });

    it('lets the host take the set on now off for tonight from its unfolded tools', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet({ arrange: true, plan: true }) }));
        await renderSheet(liveSheet({ arrange: true, plan: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const onNow = within(await screen.findByRole('dialog', { name: 'Run sheet' })).getByRole('region', { name: 'On stage: Heavy hour' });
        await userEvent.click(within(onNow).getByRole('button', { expanded: false }));
        await userEvent.click(within(onNow).getByRole('button', { name: 'Skip' }));
        expect(await screen.findByText('Skipped Heavy hour')).toBeInTheDocument();

        expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/tonight/sets/1/skipped']);
    });

    it('keeps an all-ticked set on stage until the host says Finished, with Undo (agreed 2026-12-25)', async () => {
        const sheet = liveSheet({ arrange: true, plan: true });
        sheet.sets[0]!.songs = sheet.sets[0]!.songs.map((song) => ({ ...song, played_at: '2027-01-15T21:40:00Z' }));
        sheet.tonight!.now = { set_id: 1, set_song_id: null, since: '2027-01-15T21:00:00Z' };
        const calls = fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        const onStage = within(view).getByRole('region', { name: 'On stage: Heavy hour' });
        expect(onStage).toHaveTextContent(`all ${sheet.sets[0]!.songs.length} ticked`);
        expect(within(view).queryByRole('button', { name: /played$/ })).not.toBeInTheDocument();

        await userEvent.click(within(view).getByRole('button', { name: 'Finished' }));
        expect(await screen.findByText('Heavy hour finished')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/sets/1/finish', 'POST /api/v1/jams/3/tonight/sets/1/back-on-stage']));
        expect(calls.at(-1)!.body).toEqual({ since: '2027-01-15T21:00:00Z' });
    });

    it('lets the host take the set on stage off to come back later, or finish it early', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet({ arrange: true, plan: true }) }));
        await renderSheet(liveSheet({ arrange: true, plan: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const onStage = within(await screen.findByRole('dialog', { name: 'Run sheet' })).getByRole('region', { name: 'On stage: Heavy hour' });
        await userEvent.click(within(onStage).getByRole('button', { expanded: false }));
        const tools = within(onStage).getByRole('group', { name: 'Heavy hour: tools' });
        expect(
            within(tools)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['Finished', 'Off stage', 'Skip', 'Sheet']);

        await userEvent.click(within(tools).getByRole('button', { name: 'Off stage' }));
        expect(await screen.findByText('Heavy hour off stage')).toBeInTheDocument();
        await userEvent.click(within(tools).getByRole('button', { name: 'Finished' }));

        await waitFor(() => expect(writes(calls)).toEqual(['DELETE /api/v1/jams/3/tonight/stage', 'POST /api/v1/jams/3/tonight/sets/1/finish']));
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

        // Whoever is on stage has them on the run sheet; everyone else on the jam page, under the song.
        let strip: HTMLElement;
        if (canMoveOn) {
            await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
            strip = within(await screen.findByRole('dialog')).getByRole('region', { name: 'On stage: Heavy hour' });
        } else {
            await userEvent.click(within(screen.getByRole('article', { name: 'Heavy hour' })).getByRole('button', { name: /Paranoid/ }));
            strip = screen.getByRole('group', { name: 'Paranoid: lyrics, tab and play' });
        }
        const lyrics = within(strip).getByRole('link', { name: 'Lyrics for Paranoid' });
        const tab = within(strip).getByRole('link', { name: 'Tab for Paranoid' });
        expect(lyrics).toHaveAttribute('href', 'https://genius.com/search?q=Paranoid');
        expect(tab).toHaveAttribute('href', 'https://www.songsterr.com/?pattern=Paranoid');
        expect(lyrics).toHaveAttribute('target', '_blank');
        expect(tab).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('lets the host move a set in the running order without touching the sheet', async () => {
        const calls = fakeApi(() => json(200, { data: liveSheet({ arrange: true, plan: true, aim: false }) }));
        await renderSheet(liveSheet({ arrange: true, plan: true, aim: false }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const order = screen.getByRole('list', { name: 'Running order' });
        // No menus: the set's tools unfold in place under it (agreed 2026-12-25).
        expect(within(order).queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
        await userEvent.click(within(order).getByRole('button', { name: "Priya's set" }));
        await userEvent.click(within(order).getByRole('button', { name: 'Skip' }));

        expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/tonight/sets/2/skipped']);
    });

    it('says Skip, which reads the same on any day, for a jam in the day too (user decision 2027-01-01)', async () => {
        const daytime = { ...liveSheet({ arrange: true, plan: true, aim: false }), start_time: '14:00', day_word: 'today' as const };
        fakeApi(() => json(200, { data: daytime }));
        await renderSheet(daytime);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const order = screen.getByRole('list', { name: 'Running order' });
        await userEvent.click(within(order).getByRole('button', { name: "Priya's set" }));

        expect(within(order).getByRole('button', { name: 'Skip' })).toBeInTheDocument();
        expect(within(order).queryByRole('button', { name: 'Not today' })).not.toBeInTheDocument();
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
        expect(
            within(finish)
                .getAllByRole('button')
                .map((button) => button.textContent)
                .slice(-2),
        ).toEqual(['Not yet', 'Finish the jam']);
        await userEvent.click(within(finish).getByRole('button', { name: 'Finish the jam' }));

        expect(await screen.findByText('Friday jam finished · the sheet is locked')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/finish']);
    });

    it('jumps to a set on the sheet from the running order, opening it if the night has moved past it', async () => {
        const scrolled = vi.fn();
        Element.prototype.scrollIntoView = scrolled;
        fakeApi(() => json(200, { data: heavyHourPlayed() }));
        await renderSheet(heavyHourPlayed());

        expect(screen.getByRole('button', { name: 'Heavy hour' })).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const order = screen.getByRole('list', { name: 'Running order' });
        // Played sets fold away on the run sheet (agreed 2026-12-27).
        await userEvent.click(within(order).getByRole('button', { name: 'Played · 1' }));
        await userEvent.click(within(order).getByRole('button', { name: 'Heavy hour' }));
        await userEvent.click(within(order).getByRole('button', { name: 'Heavy hour on the sheet' }));

        await waitFor(() => expect((scrolled.mock.contexts.at(-1) as HTMLElement | undefined)?.id).toBe('set-1'));
        expect(screen.getByRole('button', { name: 'Heavy hour' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('lets the host mark a played set as not played, and Undo puts it back as it was', async () => {
        const was = {
            set: { played_at: '2027-01-15T21:50:00Z', skipped_at: null },
            songs: [{ id: 11, played_at: '2027-01-15T21:40:00Z', skipped_at: null }],
            running_order: [1, 2],
        };
        const calls = fakeApi((call) =>
            call.url.endsWith('/reset') ? json(200, { data: heavyHourPlayed(), meta: { was } }) : json(200, { data: heavyHourPlayed() }),
        );
        await renderSheet(heavyHourPlayed());

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        await userEvent.click(within(screen.getByRole('list', { name: 'Running order' })).getByRole('button', { name: 'Played · 1' }));
        await userEvent.click(within(screen.getByRole('list', { name: 'Running order' })).getByRole('button', { name: 'Heavy hour' }));
        await userEvent.click(screen.getByRole('button', { name: 'Not played' }));
        expect(await screen.findByText('Marked Heavy hour not played')).toBeInTheDocument();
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

    it('lets an admin mark a set as not played on a finished jam', async () => {
        const finished: JamSheet = { ...heavyHourPlayed(), status: 'finished', tonight: null };
        const calls = fakeApi(() => json(200, { data: finished, meta: { was: { set: { played_at: null, skipped_at: null }, songs: [], running_order: [] } } }));
        await renderSetPage(finished, 1);

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^PlayedYes/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Not played' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/sets/1/reset']);
    });

    it('offers Not played for a set marked played or skipped with none of its songs ticked', async () => {
        const finished: JamSheet = { ...liveSheet(), status: 'finished', tonight: null };
        const [heavy, priyas] = finished.sets as [SheetSet, SheetSet];
        finished.sets = [
            {
                ...heavy,
                mark: 'played',
                abilities: { ...heavy.abilities, reset_played: true },
                songs: heavy.songs.map((each) => ({ ...each, played_at: null })),
            },
            { ...priyas, mark: 'skipped', abilities: { ...priyas.abilities, reset_played: true } },
        ];
        const calls = fakeApi(() => json(200, { data: finished, meta: { was: { set: { played_at: null, skipped_at: null }, songs: [], running_order: [] } } }));
        await renderSetPage(finished, 2);

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^PlayedSkipped/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Not played' }));

        expect(writes(calls)).toEqual(['POST /api/v1/jams/3/tonight/sets/2/reset']);
    });
});

/** Heavy hour has been played; Priya's set is on now. The host can reset Heavy hour. */
function heavyHourPlayed(): JamSheet {
    const sheet = liveSheet({ arrange: true, plan: true, aim: false });
    const [heavy, priyas] = sheet.sets as [SheetSet, SheetSet];
    heavy.abilities = { ...heavy.abilities, reset_played: true };
    heavy.songs = heavy.songs.map((played) => ({ ...played, played_at: '2027-01-15T21:40:00Z' }));
    priyas.abilities = { ...priyas.abilities, reset_played: true };

    return {
        ...sheet,
        timings: null,
        tonight: {
            goes_live_at: '20:00',
            is_due: false,
            now: { set_id: 2, set_song_id: 21, since: '2026-12-25T20:00:00+00:00' },
            sets: [
                { set_id: 2, state: 'on_now', place: 1 },
                { set_id: 1, state: 'played', place: null },
            ],
        },
    };
}

/** Heavy hour on now with 10 minutes left, then Priya's set, two of its three here, aimed at 21:00 (agreed 2026-12-24). */
function timedSheet(abilities: Partial<JamSheet['abilities']>, priyas: Partial<SetTiming> = {}): JamSheet {
    const sheet = liveSheet(abilities);
    const timing = (setId: number, startsAt: string, minutes: number): SetTiming => ({
        set_id: setId,
        starts_at: startsAt,
        minutes,
        lineup_changes: 0,
        is_owner_present: true,
        owner: 'here',
        aimed_at: null,
        minutes_off_aim: null,
        here: 1,
        of: 1,
        counts: 'here',
        waiting: [],
        songs: [],
        open_parts: 0,
    });

    const aimedAt = priyas.aimed_at === undefined ? '21:00' : priyas.aimed_at;

    return {
        ...sheet,
        end_time: '00:00',
        sets: sheet.sets.map((each) => (each.id === 2 ? { ...each, aimed_at: aimedAt } : each)),
        timings: {
            finishes_at: '00:20',
            spare_minutes: -20,
            sets: [
                timing(1, '21:00', 10),
                {
                    ...timing(2, '21:15', 25),
                    lineup_changes: 2,
                    aimed_at: '21:00',
                    minutes_off_aim: 15,
                    here: 2,
                    of: 3,
                    waiting: [{ name: 'Kim Lee', arriving_at: '22:00' }],
                    ...priyas,
                },
            ],
        },
    };
}

describe('Estimated times in the running order', () => {
    it('shows each set’s time, length and readiness, and whether it all fits before the end', async () => {
        fakeApi(() => json(200, { data: timedSheet({ arrange: true, plan: true, aim: true }) }));
        await renderSheet(timedSheet({ arrange: true, plan: true, aim: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        // The set on now sits above the list, with what's left of it.
        expect(within(view).getByRole('region', { name: 'On stage: Heavy hour' })).toHaveTextContent('Heavy hour Jo · 1 of 2 ticked · about 10 min left');
        const [priyas] = within(within(view).getByRole('list', { name: 'Running order' })).getAllByRole('listitem');

        // Agreed 2026-12-24 (mock-up https://claude.ai/artifact/MpR35mgR13UsaePdRurY7m): time, length and aim on the left,
        // then the set, its owner, one line of detail; then who's missing (agreed 2026-12-25).
        expect(priyas).toHaveTextContent(
            "21:1525 minaim 21:00Priya's setJoKim arrives around 10pm · 15 min late for its aim · 2 lineup changesYou're on keysYou not in yet",
        );
        // Each fact under the name carries its icon (agreed 2026-12-27): a person, then ⇄ for lineup changes.
        expect(
            within(priyas as HTMLElement)
                .getByText('Jo')
                .querySelector('svg'),
        ).not.toBeNull();
        expect(
            within(priyas as HTMLElement)
                .getByText('2 lineup changes')
                .querySelector('svg'),
        ).not.toBeNull();
        expect(
            within(priyas as HTMLElement)
                .getByText('Kim arrives around 10pm')
                .querySelector('svg'),
        ).toBeNull();
        expect(screen.getByText('Finishes about 00:20').closest('div')).toHaveTextContent(
            'Finishes about 00:2020 min overTake a set or a few songs off to finish by midnight.',
        );
    });

    it('keeps a time for a set whose owner isn’t here yet, and says so (agreed 2026-12-28)', async () => {
        const sheet = timedSheet({ arrange: true, plan: true }, { is_owner_present: false, owner: 'expected' });
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        // The set on now sits above the list, so Priya's set comes first in it.
        const priyas = within(screen.getByRole('list', { name: 'Running order' }))
            .getAllByRole('listitem')
            .find((row) => row.textContent?.includes(sheet.sets[1]!.name))!;

        expect(priyas).toHaveTextContent('21:15');
        expect(within(priyas).getByText('Jo not here yet')).toHaveClass('bg-action-soft');
        expect(screen.queryByText('Not going · 1')).not.toBeInTheDocument();
    });

    it('moves a set whose owner said they aren’t going under Not coming once the jam is on, with no time or arrows (agreed 2026-12-28)', async () => {
        const sheet = timedSheet({ arrange: true, plan: true }, { starts_at: null, minutes: 0, is_owner_present: false, owner: 'not_going' });
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const priyas = within(screen.getByRole('list', { name: 'Running order' }))
            .getAllByRole('listitem')
            .find((row) => row.textContent?.includes(sheet.sets[1]!.name))!;

        // Under its own heading, after Still to come.
        expect(screen.getByText('Not coming · 1').compareDocumentPosition(priyas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(priyas).not.toHaveTextContent('–');
        expect(within(priyas).getByText('Jo not coming')).toHaveClass('bg-problem-soft');
        expect(within(priyas).getByText('Jo', { exact: true })).toHaveClass('text-problem-ink');
        expect(within(priyas).queryByRole('button', { name: /^Move / })).not.toBeInTheDocument();
    });

    it('lets the host aim a set at a time from its unfolded tools, with Undo', async () => {
        const calls = fakeApi((call) =>
            json(200, { data: timedSheet({ aim: true }, call.method === 'PUT' ? { aimed_at: '21:30', minutes_off_aim: -15 } : {}) }),
        );
        await renderSheet(timedSheet({ aim: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        await userEvent.click(within(screen.getByRole('list', { name: 'Running order' })).getByRole('button', { name: "Priya's set" }));
        const options = screen.getByRole('group', { name: "Priya's set: tools" });
        // Only aiming: without plan there's no Skip or moving.
        expect(within(options).queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
        expect(within(options).queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument();
        // "Aim for ⌄" opens the time among the tools (agreed 2026-12-27).
        expect(within(options).queryByLabelText('Aim at, hour')).not.toBeInTheDocument();
        await userEvent.click(within(options).getByRole('button', { name: 'Aim for' }));
        // Five-minute steps (agreed 2026-12-25): an hour and a minutes list of 00, 05… 55.
        expect(within(options).getByLabelText('Aim at, hour')).toHaveValue('21');
        expect(within(options).getByLabelText('Aim at, minutes')).toHaveValue('00');
        expect(
            within(within(options).getByLabelText('Aim at, minutes'))
                .getAllByRole('option')
                .map((option) => option.textContent),
        ).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']);
        fireEvent.change(within(options).getByLabelText('Aim at, minutes'), { target: { value: '30' } });
        await userEvent.click(within(options).getByRole('button', { name: 'Save' }));

        await screen.findByText("Aimed Priya's set at 21:30");
        expect(calls.filter((call) => call.method === 'PUT').map((call) => [new URL(call.url).pathname, call.body])).toEqual([
            ['/api/v1/jams/3/tonight/sets/2/aim', { aimed_at: '21:30' }],
        ]);
        expect(screen.getByText('aim 21:30')).toBeInTheDocument();
        expect(screen.getByText(/15 min early for its aim/)).toBeInTheDocument();
    });

    it('lets the host aim a set at a time from its Options, before the night too', async () => {
        const sheet = timedSheet({}, { aimed_at: null });
        const [heavy, priyas] = sheet.sets as [SheetSet, SheetSet];
        priyas.abilities = { ...priyas.abilities, aim: true };
        const calls = fakeApi(() => json(200, { data: sheet }));
        await renderSetPage({ ...sheet, sets: [heavy, priyas] }, 2);

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Aimed timeNone/ }));
        fireEvent.change(screen.getByLabelText('Aim at, hour'), { target: { value: '21' } });
        fireEvent.change(screen.getByLabelText('Aim at, minutes'), { target: { value: '15' } });
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        await screen.findByText("Aimed Priya's set at 21:15");
        expect(calls.filter((call) => call.method === 'PUT').map((call) => [new URL(call.url).pathname, call.body])).toEqual([
            ['/api/v1/jams/3/tonight/sets/2/aim', { aimed_at: '21:15' }],
        ]);
    });

    it("doesn't show members estimated times or a time column, only aimed times (agreed 2026-12-24/25)", async () => {
        const sheet = timedSheet(
            {},
            {
                songs: [
                    { set_song_id: 22, starts_at: '21:15' },
                    { set_song_id: 21, starts_at: '21:20' },
                ],
            },
        );
        const priyas = sheet.sets[1]!;
        priyas.songs = [song(22, 'Respect', [slot(5, 'Vocals', jo)]), ...priyas.songs];
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        // No place and no aim either, since 2027-01-01: the running order is the host's (the API leaves the aim out too).
        expect(screen.queryByText(/2nd up/)).not.toBeInTheDocument();

        // Whoever's on stage ticks their set off in the run sheet, without the order.
        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        expect(within(view).queryByRole('list', { name: 'Running order' })).not.toBeInTheDocument();
        expect(within(view).queryByRole('button', { name: /^Order/ })).not.toBeInTheDocument();
        expect(within(view).queryByText(/You're on keys/)).not.toBeInTheDocument();
        expect(within(view).queryByText('Times are estimates')).not.toBeInTheDocument();
        expect(within(view).queryByText(/Finishes about/)).not.toBeInTheDocument();
    });

    it('rounds an aimed time to the nearest five minutes', () => {
        expect(roundToFiveMinutes('21:13')).toBe('21:15');
        expect(roundToFiveMinutes('21:12')).toBe('21:10');
        expect(roundToFiveMinutes('23:58')).toBe('00:00');
        expect(roundToFiveMinutes('')).toBe('');
    });

    it('words the estimates', () => {
        const timing = timedSheet({}).timings!.sets[1]!;

        expect(minutesInWords(25)).toBe('25 min');
        expect(placeInWords(2, timing, false)).toBe('2nd up · about 21:15 if we start on time');
        expect(placeInWords(2, { ...timing, starts_at: null }, true)).toBe('2nd up');
        expect(placeInWords(2, undefined, true, '21:00:00')).toBe('2nd up · aim 21:00');
        expect(readiness(set(2, "Priya's set", []), { ...timing, here: 1, of: 1 })).toEqual({ words: 'All here', isReady: true });
        expect(minutesInWords(60)).toBe('1 hr');
        expect(minutesInWords(100)).toBe('1 hr 40 min');
        expect(aimInWords({ ...timing, minutes_off_aim: 0 })).toBe('Aimed at 21:00 · on time');
        expect(aimInWords({ ...timing, starts_at: null, minutes_off_aim: null })).toBe('Aimed at 21:00');
        expect(readiness(set(2, "Priya's set", []), { ...timing, here: 3, of: 3, counts: 'going' })).toEqual({ words: 'All 3 going', isReady: true });
        // An open part means it isn't ready, however many are here.
        expect(readiness(set(2, "Priya's set", []), { ...timing, here: 3, of: 3, open_parts: 2 })).toEqual({
            words: 'All 3 here · 2 open parts',
            isReady: false,
        });
        expect(readiness(set(2, "Priya's set", []), { ...timing, open_parts: 1 })?.words).toBe('2 of 3 here · 1 open part · Kim arrives around 10pm');
        expect(finishInWords({ finishes_at: '23:10', spare_minutes: 50, sets: [] })).toEqual({
            finishes: 'Finishes about 23:10',
            spare: '50 min to spare',
            isOver: false,
        });
    });
});

/** The jam is on with nothing on stage: Heavy hour is up first (agreed 2026-12-24). */
function emptyStage(abilities: Partial<JamSheet['abilities']>): JamSheet {
    const sheet = timedSheet(abilities);

    return {
        ...sheet,
        sets: sheet.sets.map((each) => ({ ...each, songs: each.songs.map((one) => ({ ...one, played_at: null })) })),
        tonight: {
            goes_live_at: '20:00',
            is_due: false,
            now: null,
            sets: [
                { set_id: 1, state: 'to_come', place: 1 },
                { set_id: 2, state: 'to_come', place: 2 },
            ],
        },
    };
}

describe('Nothing on stage', () => {
    it('lets the host start the set up first, with Undo', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'POST' ? liveSheet({ move_on: true }) : emptyStage({ move_on: true }) }));
        await renderSheet(emptyStage({ move_on: true }));

        const strip = await openView();
        expect(within(strip).getByText('Nothing on yet')).toBeInTheDocument();
        expect(within(strip).getByText('Up first')).toBeInTheDocument();
        expect(within(strip).getByText('Jo · 2 songs · about 10 min', { exact: false })).toHaveTextContent('Jo · 2 songs · about 10 min · All here');
        await userEvent.click(within(strip).getByRole('button', { name: 'Start Heavy hour →' }));

        await screen.findByText('Heavy hour is on');
        expect(writes(calls)).toContain('POST /api/v1/jams/3/tonight/sets/1/start');
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(writes(calls)).toContain('DELETE /api/v1/jams/3/tonight/stage'));
    });

    it('tells everyone else nothing is on yet, not what is up first or when they are on, without a Start button', async () => {
        fakeApi(() => json(200, { data: emptyStage({ move_on: false }) }));
        await renderSheet(emptyStage({ move_on: false }));

        // Members stay on the jam page (agreed 2026-12-27). Until the host starts a set, nobody is told
        // what's next (user decision 2027-01-01).
        const line = screen.getByRole('region', { name: 'Now' });
        expect(line).toHaveTextContent(/^Nothing on yet$/);
        expect(within(line).queryByRole('button')).not.toBeInTheDocument();
    });
});

/** On the day, not started yet: due at 20:00, or past it (`isDue`). */
function notStarted(abilities: Partial<JamSheet['abilities']>, isDue: boolean): JamSheet {
    const sheet = emptyStage(abilities);

    return { ...sheet, status: 'upcoming', tonight: { ...sheet.tonight!, is_due: isDue } };
}

describe('Starting the jam, only ever by hand (user decision 2026-12-30)', () => {
    it('says when the jam starts, and asks the host to start it once that time has passed', async () => {
        const calls = fakeApi((call) => json(200, { data: call.method === 'POST' ? emptyStage({ start_jam: false }) : notStarted({ start_jam: true }, true) }));
        await renderSheet(notStarted({ start_jam: true }, true));

        const line = screen.getByRole('region', { name: 'Tonight' });
        expect(line).toHaveTextContent('Not started yet · due at 20:00');
        await userEvent.click(screen.getByRole('button', { name: 'Start the jam' }));

        await screen.findByText('Friday jam is live');
        expect(writes(calls)).toContain('POST /api/v1/jams/3/tonight/start');
    });

    it('has no Start the jam on the jam page before the start time', async () => {
        fakeApi(() => json(200, { data: notStarted({ start_jam: true }, false) }));
        await renderSheet(notStarted({ start_jam: true }, false));

        expect(screen.getByRole('region', { name: 'Tonight' })).toHaveTextContent('Starts at 20:00');
        expect(screen.queryByRole('button', { name: 'Start the jam' })).not.toBeInTheDocument();
    });

    it('tells everyone else it’s starting soon, never who starts it', async () => {
        fakeApi(() => json(200, { data: notStarted({ start_jam: false }, true) }));
        await renderSheet(notStarted({ start_jam: false }, true));

        expect(screen.getByRole('region', { name: 'Tonight' })).toHaveTextContent('Starting soon');
        expect(screen.queryByRole('button', { name: 'Start the jam' })).not.toBeInTheDocument();
    });
});

/** A free jam (user decision 2027-01-02): a set with a length and no songs. */
function freeJamSet(
    id: number,
    name: string,
    freeJam: NonNullable<SheetSet['free_jam']> = { minutes: 15, ran_minutes: null, notes: null, players: [] },
): SheetSet {
    return { ...set(id, name, []), free_jam: freeJam };
}

/** Nothing on, with Birthday band (a 15-minute free jam) last in the order. */
function withFreeJam(abilities: Partial<JamSheet['abilities']>): JamSheet {
    const sheet = emptyStage(abilities);

    return {
        ...sheet,
        sets: [...sheet.sets, freeJamSet(7, 'Birthday band')],
        tonight: { ...sheet.tonight!, sets: [...sheet.tonight!.sets, { set_id: 7, state: 'to_come', place: 3 }] },
    };
}

/** Birthday band on stage for the last 11 minutes. */
function freeJamOnStage(abilities: Partial<JamSheet['abilities']>): JamSheet {
    const sheet = withFreeJam(abilities);
    const since = new Date(Date.now() - 11 * 60_000 - 5_000).toISOString();

    return {
        ...sheet,
        tonight: {
            ...sheet.tonight!,
            now: { set_id: 7, set_song_id: null, since },
            sets: [
                { set_id: 7, state: 'on_now', place: 1 },
                { set_id: 1, state: 'to_come', place: 2 },
                { set_id: 2, state: 'to_come', place: 3 },
            ],
        },
    };
}

describe('Free jams (user decision 2027-01-02)', () => {
    it('puts one straight on from the empty stage: a name and a length, with Undo', async () => {
        const calls = fakeApi((call) =>
            json(200, { data: call.url.endsWith('/free-jams') ? freeJamOnStage({ move_on: true, plan: true }) : emptyStage({ move_on: true, plan: true }) }),
        );
        await renderSheet(emptyStage({ move_on: true, plan: true }));

        const strip = await openView();
        await userEvent.click(within(strip).getByRole('button', { name: 'Free jam' }));
        const form = within(strip).getByRole('form', { name: 'New free jam' });
        expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveAttribute('placeholder', 'Free jam');
        expect(within(form).getByText('15 min')).toBeInTheDocument();
        await userEvent.type(within(form).getByRole('textbox', { name: 'Name' }), 'Birthday band');
        await userEvent.click(within(form).getByRole('button', { name: '5 minutes longer' }));
        await userEvent.click(within(form).getByRole('button', { name: 'Start free jam' }));

        await screen.findByText('Birthday band is on');
        expect(calls.find((call) => call.url.endsWith('/free-jams'))?.body).toEqual({
            name: 'Birthday band',
            minutes: 20,
            description: null,
            notes: null,
            players: [],
            start: true,
        });
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(writes(calls)).toContain('DELETE /api/v1/jams/3/tonight/free-jams/7'));
        expect(writes(calls)).toContain('DELETE /api/v1/jams/3/tonight/stage');
    });

    it('keeps the length between 5 and 60 minutes', async () => {
        fakeApi(() => json(200, { data: emptyStage({ move_on: true, plan: true }) }));
        await renderSheet(emptyStage({ move_on: true, plan: true }));

        const strip = await openView();
        await userEvent.click(within(strip).getByRole('button', { name: 'Free jam' }));
        const shorter = within(strip).getByRole('button', { name: '5 minutes shorter' });
        await userEvent.click(shorter);
        await userEvent.click(shorter);
        expect(within(strip).getByText('5 min')).toBeInTheDocument();
        expect(shorter).toBeDisabled();
    });

    it('adds one to the end of the order with + Free jam, beside + Start a new set', async () => {
        const calls = fakeApi((call) =>
            json(200, {
                data: call.url.endsWith('/free-jams')
                    ? withFreeJam({ move_on: true, plan: true, start_set: true })
                    : emptyStage({ move_on: true, plan: true, start_set: true }),
            }),
        );
        await renderSheet(emptyStage({ move_on: true, plan: true, start_set: true }));

        await openView();
        const view = screen.getByRole('dialog');
        expect(within(view).getByRole('button', { name: '+ Start a new set' })).toBeInTheDocument();
        await userEvent.click(within(view).getByRole('button', { name: '+ Free jam' }));
        await userEvent.click(within(view).getByRole('button', { name: 'Add to the order' }));

        await screen.findByText('Added Birthday band to the order');
        expect(calls.find((call) => call.url.endsWith('/free-jams'))?.body).toEqual({
            name: null,
            minutes: 15,
            description: null,
            notes: null,
            players: [],
            start: false,
        });
    });

    it('is a lilac row in the order with its length and a Free jam tag, and Edit and Remove', async () => {
        const calls = fakeApi(() => json(200, { data: withFreeJam({ move_on: true, plan: true, arrange: true }) }));
        await renderSheet(withFreeJam({ move_on: true, plan: true, arrange: true }));
        await openView();

        const order = within(screen.getByRole('dialog')).getByRole('list', { name: 'Running order' });
        const row = within(order).getByRole('button', { name: 'Birthday band' });
        expect(row).toHaveTextContent('Free jam');
        expect(row.closest('li')).toHaveClass('bg-free-jam-soft!');

        await userEvent.click(row);
        await userEvent.click(within(order).getByRole('button', { name: 'Edit' }));
        const form = within(order).getByRole('form', { name: 'Change Birthday band' });
        expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveValue('Birthday band');
        await userEvent.click(within(form).getByRole('button', { name: '5 minutes longer' }));
        await userEvent.click(within(form).getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(calls.find((call) => call.url.endsWith('/free-jams/7') && call.method === 'PUT')?.body).toEqual({
                name: 'Birthday band',
                minutes: 20,
                description: null,
                notes: null,
                players: [],
            }),
        );

        await userEvent.click(within(order).getByRole('button', { name: 'Remove' }));
        await screen.findByText('Removed Birthday band');
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(writes(calls)).toContain('POST /api/v1/jams/3/tonight/free-jams/7/restore'));
    });

    it('shows the host how long is left on stage, with Finished, Off stage and Edit', async () => {
        const calls = fakeApi((call) =>
            json(200, {
                data: call.url.endsWith('/finish')
                    ? withFreeJam({ move_on: true, plan: true, arrange: true })
                    : freeJamOnStage({ move_on: true, plan: true, arrange: true }),
            }),
        );
        const sheet = freeJamOnStage({ move_on: true, plan: true, arrange: true });
        await renderSheet({ ...sheet, timings: { finishes_at: null, spare_minutes: null, sets: [] } });
        await userEvent.click(within(screen.getByRole('region', { name: 'Now' })).getByRole('button', { name: 'Run sheet' }));

        const stage = within(screen.getByRole('dialog')).getByRole('region', { name: 'On stage: Birthday band' });
        expect(stage).toHaveTextContent('4 min left of 15');
        expect(within(stage).getByRole('button', { name: 'Off stage' })).toBeInTheDocument();
        expect(within(stage).getByRole('button', { name: 'Edit' })).toBeInTheDocument();

        await userEvent.click(within(stage).getByRole('button', { name: 'Finished' }));
        await waitFor(() => expect(writes(calls)).toContain('POST /api/v1/jams/3/tonight/sets/7/finish'));
    });

    it('says how far over it has run, in amber', () => {
        const since = new Date(Date.now() - 18 * 60_000 - 5_000).toISOString();

        expect(freeJamTimeLeft(15, since)).toEqual({ words: '3 min over', isOver: true });
        expect(freeJamTimeLeft(15, new Date().toISOString())).toEqual({ words: '15 min left', isOver: false });
    });

    it('is a slim card on the sheet for everyone: about how long, then how long it ran', async () => {
        const sheet = withFreeJam({});
        const played = {
            ...sheet,
            sets: sheet.sets.map((each) => (each.id === 7 ? freeJamSet(7, 'Birthday band', { minutes: 15, ran_minutes: 18, notes: null, players: [] }) : each)),
        };
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);

        const card = screen.getByRole('region', { name: 'Birthday band' });
        expect(card).toHaveTextContent('Free jam');
        expect(card).toHaveTextContent('About 15 min');
        expect(within(card).queryByRole('button')).not.toBeInTheDocument();
        expect(freeJamLength({ ...played.sets[2]!, mark: 'played' } as Parameters<typeof freeJamLength>[0])).toBe('Played · 18 min');
    });

    it('takes a description, who’s playing (people from the app and written-in names) and notes (user decision 2027-01-02)', async () => {
        const calls = fakeApi((call) =>
            call.url.includes('/people')
                ? json(200, { data: [jo] })
                : json(200, {
                      data: call.url.endsWith('/free-jams') ? freeJamOnStage({ move_on: true, plan: true }) : emptyStage({ move_on: true, plan: true }),
                  }),
        );
        await renderSheet(emptyStage({ move_on: true, plan: true }));

        const strip = await openView();
        await userEvent.click(within(strip).getByRole('button', { name: 'Free jam' }));
        const form = within(strip).getByRole('form', { name: 'New free jam' });
        await userEvent.type(within(form).getByRole('textbox', { name: /Description/ }), 'Happy 40th, Jo!');
        const who = within(form).getByRole('textbox', { name: /Who’s playing/ });
        await userEvent.type(who, 'Jo');
        await userEvent.click(await within(form).findByRole('button', { name: 'Jo' }));
        await userEvent.type(who, 'Dave');
        await userEvent.click(within(form).getByRole('button', { name: '+ Write in “Dave”' }));
        await userEvent.type(who, 'Lee{Enter}');
        await userEvent.click(within(form).getByRole('button', { name: 'Take Lee off' }));
        expect(within(form).getByRole('list', { name: 'Who’s playing' })).toHaveTextContent('JoDave');
        await userEvent.type(within(form).getByRole('textbox', { name: /Notes/ }), 'Dave needs the house bass');
        await userEvent.click(within(form).getByRole('button', { name: 'Start free jam' }));

        await screen.findByText('Birthday band is on');
        expect(calls.find((call) => call.url.endsWith('/free-jams'))?.body).toEqual({
            name: null,
            minutes: 15,
            description: 'Happy 40th, Jo!',
            notes: 'Dave needs the house bass',
            players: [
                { person_id: 8, name: null },
                { person_id: null, name: 'Dave' },
            ],
            start: true,
        });
    });

    it('shows its description and who’s playing on the card, never notes', async () => {
        const details = { description: 'Happy 40th, Jo!' };
        const players = [
            { person: jo, name: 'Jo' },
            { person: null, name: 'Dave' },
        ];
        const withDetails = (sheet: JamSheet, notes: string | null): JamSheet => ({
            ...sheet,
            sets: sheet.sets.map((each) =>
                each.id === 7 ? { ...freeJamSet(7, 'Birthday band', { minutes: 15, ran_minutes: null, notes, players }), ...details } : each,
            ),
        });
        const member = withDetails(withFreeJam({}), null);
        fakeApi(() => json(200, { data: member }));
        await renderSheet(member);

        const card = screen.getByRole('region', { name: 'Birthday band' });
        expect(card).toHaveTextContent('Happy 40th, Jo!');
        expect(within(card).getByRole('link', { name: 'Jo' })).toHaveAttribute('href', '/people/8');
        expect(card).toHaveTextContent('Jo · Dave');
        expect(card).not.toHaveTextContent('Notes');
    });

    it('shows the host its notes on stage, with its description and who’s playing', async () => {
        const players = [
            { person: jo, name: 'Jo' },
            { person: null, name: 'Dave' },
        ];
        const sheet = freeJamOnStage({ move_on: true, plan: true });
        const host: JamSheet = {
            ...sheet,
            sets: sheet.sets.map((each) =>
                each.id === 7
                    ? {
                          ...freeJamSet(7, 'Birthday band', { minutes: 15, ran_minutes: null, notes: 'Dave needs the house bass', players }),
                          description: 'Happy 40th, Jo!',
                      }
                    : each,
            ),
        };
        fakeApi(() => json(200, { data: host }));
        await renderSheet(host);
        await userEvent.click(within(screen.getByRole('region', { name: 'Now' })).getByRole('button', { name: 'Run sheet' }));
        const stage = within(screen.getByRole('dialog')).getByRole('region', { name: 'On stage: Birthday band' });
        expect(stage).toHaveTextContent('Happy 40th, Jo!');
        expect(stage).toHaveTextContent('Jo · Dave');
        expect(stage).toHaveTextContent('Notes · Dave needs the house bass');
    });

    it('says its name on the Live line while it’s on', () => {
        expect(liveInWords(freeJamOnStage({}))).toEqual({ words: 'Birthday band', isOn: true });
    });
});

/** The app layout's Live pill and the full-screen layer, on another page (agreed 2026-12-24). */
function Layout() {
    const jams = useLiveJams();

    return (
        <>
            <p>Songbook</p>
            {jams.length > 0 ? <LiveCorner jams={jams} /> : null}
            <LiveLayer />
        </>
    );
}

function BadgeLayout() {
    const jams = useLiveJams();
    const where = useRouterState({ select: (state) => state.location.pathname });

    return (
        <>
            <p data-testid="where">{where}</p>
            {jams.length > 0 ? <LiveCorner jams={jams} /> : null}
            <LiveLayer />
        </>
    );
}

async function renderBadge(sheet: JamSheet) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(sheet.id), sheet);
    queryClient.setQueryData(sheetKeys.jams(), { jams: [{ id: sheet.id, name: sheet.name, status: 'in_session' }], canAddJam: false });

    await renderWithProviders(
        <UndoProvider>
            <BadgeLayout />
        </UndoProvider>,
        { queryClient, path: '/songbook' },
    );
}

async function renderLayout(sheet: JamSheet, status: 'in_session' | 'upcoming' = 'in_session') {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(sheet.id), sheet);
    queryClient.setQueryData(sheetKeys.jams(), { jams: [{ id: sheet.id, name: sheet.name, status }], canAddJam: false });

    await renderWithProviders(
        <UndoProvider>
            <Layout />
        </UndoProvider>,
        { queryClient, path: '/songbook' },
    );
}

describe('The Live pill', () => {
    it('says what is on from any page and opens the run sheet full screen, which ✕ and Escape close', async () => {
        fakeApi((call) =>
            call.url.endsWith('/jams')
                ? json(200, { data: [{ id: 3, name: 'Friday jam', status: 'in_session' }], abilities: { add_jam: false } })
                : json(200, { data: liveSheet({ arrange: true, plan: true }) }),
        );
        await renderLayout(liveSheet({ arrange: true, plan: true }));

        const pill = screen.getByRole('button', { name: /^Live: / });
        // Just "Live" for everyone (agreed 2026-12-26); what's on is in its name for screen readers.
        expect(pill).toHaveTextContent(/^Live/);
        expect(pill).toHaveAccessibleName("Live: Paranoid · Heavy hour, you're on next. Open the run sheet");
        await userEvent.click(pill);

        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        expect(within(view).getByText('Friday jam · on now')).toBeInTheDocument();
        // Undo drops to the bottom of the screen while the view is open.
        expect(document.documentElement.dataset.liveView).toBe('open');
        expect(within(view).getByRole('list', { name: 'Running order' })).toBeInTheDocument();
        expect(within(view).getByRole('button', { name: 'Close the run sheet' })).toHaveFocus();
        await userEvent.click(within(view).getByRole('button', { name: 'Close the run sheet' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(document.documentElement.dataset.liveView).toBeUndefined();

        await userEvent.click(screen.getByRole('button', { name: /^Live: / }));
        await screen.findByRole('dialog', { name: 'Run sheet' });
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it("opens the running order from the jam page's line, and the run sheet for the host", async () => {
        fakeApi(() => json(200, { data: liveSheet() }));
        await renderSheet(liveSheet());

        await userEvent.click(within(screen.getByRole('region', { name: 'Now' })).getByRole('button', { name: 'Run sheet' }));
        expect(await screen.findByRole('dialog', { name: 'Run sheet' })).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('leaves moving the jam on to the strip and the running order, on purpose (agreed 2026-12-24)', async () => {
        fakeApi((call) =>
            call.url.endsWith('/jams')
                ? json(200, { data: [{ id: 3, name: 'Friday jam', status: 'in_session' }], abilities: { add_jam: false } })
                : json(200, { data: liveSheetWithMoreToCome() }),
        );
        await renderLayout(liveSheetWithMoreToCome());

        expect(screen.queryByRole('button', { name: 'Next →' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /^Live: / }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        // Whoever's on stage ticks the song off there (agreed 2026-12-25).
        expect(within(view).getByRole('button', { name: '✓ Paranoid played' })).toBeInTheDocument();
    });

    it('says when you are up in the set on stage, as "up next", and takes members to the jam', async () => {
        const sheet = liveSheet({ move_on: false });
        sheet.sets[0]!.songs.push(song(14, 'Iron Man', [slot(9, 'Keys', you)]));
        fakeApi((call) =>
            call.url.endsWith('/jams')
                ? json(200, { data: [{ id: 3, name: 'Friday jam', status: 'in_session' }], abilities: { add_jam: false } })
                : json(200, { data: sheet }),
        );
        await renderBadge(sheet);

        const circle = screen.getByRole('button', { name: /^Live: / });
        // Members' Live goes to the live jam's page (agreed 2026-12-27), not a running order of their own.
        expect(circle).toHaveAccessibleName("Live: Paranoid · Heavy hour, you're on next. Go to the jam");
        expect(circle).toHaveTextContent('Liveup next');
        await userEvent.click(circle);
        await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/jams/3'));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it("doesn't tell members they're up in a later set: the order can change until the host starts it (user decision 2027-01-01)", async () => {
        fakeApi((call) =>
            call.url.endsWith('/jams')
                ? json(200, { data: [{ id: 3, name: 'Friday jam', status: 'in_session' }], abilities: { add_jam: false } })
                : json(200, { data: liveSheet({ move_on: false }) }),
        );
        await renderLayout(liveSheet({ move_on: false }));

        expect(screen.getByRole('button', { name: /^Live: / })).toHaveAccessibleName('Live: Paranoid · Heavy hour. Go to the jam');
        expect(screen.queryByText('up next')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Next →' })).not.toBeInTheDocument();
    });

    it('is not there unless a jam is on', async () => {
        fakeApi(() => json(200, { data: [], abilities: { add_jam: false } }));
        await renderLayout(liveSheet(), 'upcoming');

        expect(screen.getByText('Songbook')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Live: / })).not.toBeInTheDocument();
    });

    it('says when nothing is on, and what is up first or last played', () => {
        expect(liveInWords(liveSheet())).toEqual({ words: 'Paranoid · Heavy hour', isOn: true });
        expect(liveInWords(emptyStage({}))).toEqual({ words: 'Nothing on yet · Heavy hour up first', isOn: false });
    });
});

describe('The calmer running order (agreed 2026-12-24)', () => {
    it("unfolds a set in place to say who's on its songs still to come in plain words, and what it needs, one set at a time", async () => {
        const sheet = heavyHourPlayed();
        // The order is the host's and admins' (user decision 2027-01-01): one who can only aim sets, not move them.
        sheet.abilities = { ...sheet.abilities, arrange: false, plan: false, aim: true };
        sheet.tonight = {
            ...sheet.tonight!,
            now: null,
            sets: [
                { set_id: 1, state: 'to_come', place: 1 },
                { set_id: 2, state: 'to_come', place: 2 },
            ],
        };
        sheet.sets[0]!.songs = sheet.sets[0]!.songs.map((each) => ({ ...each, played_at: null }));
        fakeApi(() => json(200, { data: sheet }));
        await renderSheet(sheet);
        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        const order = within(view).getByRole('list', { name: 'Running order' });

        const heavy = within(order).getByRole('button', { name: 'Heavy hour' });
        expect(heavy).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(heavy);
        expect(heavy).toHaveAttribute('aria-expanded', 'true');

        const songs = within(view).getByRole('list', { name: 'Songs in Heavy hour' });
        expect(songs).toHaveTextContent('ParanoidJo drums (not in yet)Needsbass');
        // Plain words, not part notes: nothing here looks like it changes who plays.
        expect(within(view).queryByRole('list', { name: /^Parts on / })).not.toBeInTheDocument();
        // The same box as the set on stage, a heading per group (agreed 2026-12-27).
        expect(within(view).getByText('Open parts · 1')).toBeInTheDocument();
        const callOut = within(view).getByRole('group', { name: 'What Heavy hour needs' });
        expect(within(callOut).getByRole('list', { name: 'Open parts' })).toHaveTextContent('Bass: Paranoid');
        expect(within(callOut).getByRole('list', { name: 'Not in yet' })).toHaveTextContent('Jodrums on Enter Sandman, Paranoid');
        // No moving or putting on without arranging: aiming, and the way to the sheet.
        const tools = within(view).getByRole('group', { name: 'Heavy hour: tools' });
        // With the set's details, before its tools and songs (agreed 2026-12-27).
        expect(callOut.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(callOut.compareDocumentPosition(songs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(
            within(tools)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['Aim for', 'Sheet']);

        await userEvent.click(within(order).getByRole('button', { name: "Priya's set" }));
        expect(heavy).toHaveAttribute('aria-expanded', 'false');
        expect(within(view).getByRole('list', { name: "Songs in Priya's set" })).toHaveTextContent('Valerie');
    });

    it('keeps skipped songs in view, since they can come back (agreed 2026-12-25)', async () => {
        const skipped = () => {
            const sheet = liveSheet({ aim: true });
            sheet.tonight = {
                ...sheet.tonight!,
                now: null,
                sets: [
                    { set_id: 1, state: 'to_come', place: 1 },
                    { set_id: 2, state: 'to_come', place: 2 },
                ],
            };
            const sandman = sheet.sets[0]!.songs[0]!;
            sheet.sets[0]!.songs[0] = { ...sandman, played_at: null, is_skipped: true };
            return sheet;
        };
        fakeApi(() => json(200, { data: skipped() }));
        await renderSheet(skipped());

        // On the sheet, a skipped song keeps its parts.
        const row = screen.getByRole('heading', { level: 4, name: 'Enter Sandman' }).closest('li')!;
        expect(row).toHaveTextContent('Skipped');
        expect(row).toHaveTextContent('Drums');

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        await userEvent.click(within(within(view).getByRole('list', { name: 'Running order' })).getByRole('button', { name: 'Heavy hour' }));
        expect(within(view).getByRole('list', { name: 'Songs in Heavy hour' })).toHaveTextContent('Enter SandmanSkippedJo drums');
    });

    it('moves a set up or down from arrows on its row, without unfolding it (agreed 2026-12-26)', async () => {
        const calls = fakeApi(() => json(200, { data: emptyStage({ arrange: true, plan: true }) }));
        await renderSheet(emptyStage({ arrange: true, plan: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        expect(within(view).queryByRole('button', { name: 'Reorder' })).not.toBeInTheDocument();

        const order = within(view).getByRole('list', { name: 'Running order' });
        // The last set can't go down; the first can't go up.
        expect(within(order).getByRole('button', { name: "Move Priya's set down" })).toBeDisabled();
        expect(within(order).getByRole('button', { name: "Priya's set" })).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(within(order).getByRole('button', { name: "Move Priya's set up" }));
        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/jams/3/tonight/running-order']));

        // Unfolded, the other tools are still there, without a second pair of arrows.
        await userEvent.click(within(order).getByRole('button', { name: "Priya's set" }));
        const tools = within(view).getByRole('group', { name: "Priya's set: tools" });
        expect(within(tools).getByRole('button', { name: 'Skip' })).toBeInTheDocument();
        expect(within(tools).queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument();
    });

    it('moves the set the moment the arrow is tapped, before the answer, and puts it back if the save fails (agreed 2026-12-26)', async () => {
        let answer: (response: Response) => void = () => {};
        fakeApi((call) =>
            call.method === 'PUT' ? new Promise<Response>((resolve) => (answer = resolve)) : json(200, { data: emptyStage({ arrange: true, plan: true }) }),
        );
        await renderSheet(emptyStage({ arrange: true, plan: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Run sheet' }));
        const view = await screen.findByRole('dialog', { name: 'Run sheet' });
        const order = within(view).getByRole('list', { name: 'Running order' });
        const names = () =>
            within(order)
                .getAllByRole('button', { name: /^(Heavy hour|Priya's set)$/ })
                .map((button) => button.getAttribute('aria-label'));
        expect(names()).toEqual(['Heavy hour', "Priya's set"]);

        await userEvent.click(within(order).getByRole('button', { name: "Move Priya's set up" }));
        // Still waiting on the server, and already moved.
        expect(names()).toEqual(["Priya's set", 'Heavy hour']);

        answer(json(500, { message: 'Something went wrong.' }));
        await waitFor(() => expect(names()).toEqual(['Heavy hour', "Priya's set"]));
    });

    it("groups what a set needs by person and by song: not going is definite, not in yet only once it's on (agreed 2026-12-25)", () => {
        const jane: Person = { id: 9, name: 'Jane', kind: 'someone', photo_url: null, attendance: 'not_coming', is_here: false };
        const bob: Person = { id: 10, name: 'Bob', kind: 'someone', photo_url: null, attendance: 'coming', is_here: false };
        const dee: Person = { id: 11, name: 'Dee', kind: 'someone', photo_url: null, attendance: 'coming', is_here: true };
        const alestorm = set(5, 'Alestorm', [
            song(51, 'Keelhauled', [slot(51, 'Lead guitar', bob), slot(52, 'Bass', jane), slot(53, 'Drums', dee)]),
            song(52, 'Hangover', [slot(54, 'Bass', jane), slot(55, 'Vocals', null)]),
            song(53, 'Drink', [slot(56, 'Bass', bob), slot(57, 'Bass', jane)]),
        ]);

        const live = needsOf(alestorm, true);
        expect(live.notComing).toEqual([{ name: 'Jane', parts: [{ part: 'bass', songs: ['Keelhauled', 'Hangover', 'Drink'] }] }]);
        expect(live.notInYet).toEqual([
            {
                name: 'Bob',
                parts: [
                    { part: 'lead guitar', songs: ['Keelhauled'] },
                    { part: 'bass', songs: ['Drink'] },
                ],
            },
        ]);
        expect(live.open).toEqual([{ song: 'Hangover', parts: ['vocals'] }]);
        expect(needsSummary(live, true).map((tag) => tag.words)).toEqual(['Jane not coming', 'Bob not in yet', '1 open part']);

        // Before it starts, only who isn't coming.
        const before = needsOf(alestorm, false);
        expect(before.notInYet).toEqual([]);
        expect(needsSummary(before, false).map((tag) => tag.words)).toEqual(['Jane not going', '1 open part']);
        // By part for the mic, biggest gap first; "Every song" when it's all of them.
        const muse = needsOf(
            set(7, 'Muse', [
                song(71, 'Exo-Politics', [slot(71, 'Bass', null), slot(72, 'Drums', null)]),
                song(72, 'Assassin', [slot(73, 'Bass', null), slot(74, 'Vocals', null)]),
                song(73, 'Psycho', [slot(75, 'Bass', null), slot(76, 'Drums', null)]),
            ]),
            true,
        );
        expect(openByPart(muse)).toEqual([
            { part: 'bass', songs: ['Exo-Politics', 'Assassin', 'Psycho'], isEverySong: true },
            { part: 'drums', songs: ['Exo-Politics', 'Psycho'], isEverySong: false },
            { part: 'vocals', songs: ['Assassin'], isEverySong: false },
        ]);
        expect(needsSummary(needsOf(set(6, 'Motown', [song(61, 'Respect', [slot(61, 'Vocals', dee)])]), true), true)).toEqual([
            { words: 'All here', tone: 'ready' },
        ]);
    });

    it('says "not going" before the jam and "not coming" once check-in opens, for everyone (agreed 2026-12-28)', () => {
        const before = timedSheet({});

        expect(goingWord({ ...before, status: 'upcoming', door: null })).toBe('going');
        expect(goingWord({ ...before, status: 'upcoming', door: { here: [], going: [] } })).toBe('coming');
        expect(goingWord({ ...before, status: 'in_session', door: null })).toBe('coming');
    });

    it('shows one status per set, the most pressing first', () => {
        const priyas = timedSheet({}).sets[1]!;
        const timing = timedSheet({}).timings!.sets[1]!;

        expect(setStatus(priyas, { ...timing, is_owner_present: false, owner: 'expected' })?.words).toBe('Jo not here yet');
        expect(setStatus(priyas, { ...timing, is_owner_present: false, owner: 'expected', counts: 'going' })?.words).toBe('Jo hasn’t said');
        expect(setStatus(priyas, { ...timing, is_owner_present: false, owner: 'not_going' })).toEqual({
            words: 'Jo not coming',
            isReady: false,
            isProblem: true,
        });
        expect(setStatus(priyas, { ...timing, open_parts: 3 })).toEqual({ words: '2 of 3 here', isReady: false });
        expect(setStatus(priyas, { ...timing, here: 3, open_parts: 3 })).toEqual({ words: '3 open parts', isReady: false });
        expect(setStatus(priyas, { ...timing, here: 3 })).toEqual({ words: 'Ready', isReady: true });
    });
});

/** An upcoming jam a fortnight away, for the host: the order in `plan`, Jo on drums saying not going, Heavy hour's runner not said. */
function planningSheet(): JamSheet {
    const sheet = liveSheet({ plan: true, move_on: false });
    const notGoing: Person = { ...jo, attendance: 'not_coming' };
    const sets = sheet.sets.map((each) => ({
        ...each,
        songs: each.songs.map((each) => ({
            ...each,
            played_at: null,
            slots: each.slots.map((slot) => (slot.person?.id === jo.id ? { ...slot, person: notGoing } : slot)),
        })),
    }));

    return {
        ...sheet,
        status: 'upcoming',
        sets,
        tonight: null,
        plan: {
            goes_live_at: '20:00',
            is_due: false,
            now: null,
            sets: [
                { set_id: 1, state: 'to_come', place: 1 },
                { set_id: 2, state: 'to_come', place: 2 },
            ],
        },
        timings: {
            finishes_at: '20:40',
            spare_minutes: null,
            sets: [
                { ...timedSheet({}).timings!.sets[0]!, set_id: 1, owner: 'expected', is_owner_present: false },
                { ...timedSheet({}).timings!.sets[0]!, set_id: 2 },
            ],
        },
        answers: { going: [you, { ...jo, id: 9, name: 'Kim Lee' }], maybe: [{ ...jo, id: 10, name: 'Ade' }] },
    };
}

describe('The run sheet before the day (user decision 2027-01-01)', () => {
    it('opens from the jam’s cog and says who said what: runners not said, not going with parts, going, maybe', async () => {
        fakeApi(() => json(200, { data: planningSheet() }));
        await renderSheet(planningSheet());

        await userEvent.click(screen.getByRole('button', { name: 'Jam options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Run sheet/ }));
        const people = within(await screen.findByRole('dialog')).getByRole('region', { name: 'People' });

        expect(within(people).getByRole('list', { name: 'Running a set, hasn’t said' })).toHaveTextContent('Jo · Heavy hour');
        expect(within(people).getByRole('list', { name: 'Not going · 1' })).toHaveTextContent('Jodrums on Enter Sandman, Paranoid');
        expect(people).toHaveTextContent('Going · 2Sam, Kim Lee');
        expect(people).toHaveTextContent('Maybe · 1Ade');
    });
});
