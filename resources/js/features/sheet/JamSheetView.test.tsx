import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSlot } from './queries';
import { authKeys } from '@/features/auth/queries';

const you = { id: 7, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;

function slot(id: number, part: string, person: SheetSlot['person'] = null, version = 1): SheetSlot {
    const isYours = person?.kind === 'you';

    return {
        id,
        version,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        interested: [],
        abilities: { sign_up: person === null, swap_to: false, take_name_off: isYours, ask_to_swap: false, show_interest: false },
        ask_to_swap_refusal: null,
        would_free: [],
    };
}

const sheet: JamSheet = {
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
    sets: [
        {
            id: 1,
            version: 1,
            name: 'Early doors',
            aimed_at: null,
            is_featured: false,
            mark: null,
            free_jam: null,
            is_taking_names: true,
            is_taking_names_on_set: true,
            is_looking_for_performers: false,
            description: null,
            owner: { id: 2, name: 'Priya', kind: 'someone', photo_url: null, attendance: null, is_here: false },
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
                    lyrics_url: 'https://genius.com/search?q=Valerie',
                    tab_url: 'https://www.songsterr.com/?pattern=Valerie',
                    play_url: '#',
                    played_at: null,
                    is_skipped: false,
                    slots: [
                        slot(1, 'Vocals', { id: 2, name: 'Priya', kind: 'someone', photo_url: null, attendance: 'not_coming', is_here: false }),
                        slot(2, 'Backing vocals', you, 4),
                        slot(3, 'Bass', you, 2),
                        slot(4, 'Keys'),
                    ],
                },
            ],
        },
    ],
};

type Call = { url: string; method: string; body: unknown };

let calls: Call[];
let respond: (call: Call) => Response | Promise<Response>;
/** The sheet as the fake server has it; writes change it so refetches agree. */
let server: JamSheet;

function store(changed: SheetSlot): SheetSlot {
    for (const song of server.sets.flatMap((set) => set.songs)) {
        song.slots = song.slots.map((existing) => (existing.id === changed.id ? { ...changed, part: existing.part } : existing));
    }

    return changed;
}

function json(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
    calls = [];
    server = structuredClone(sheet);
    document.cookie = 'XSRF-TOKEN=test';
    respond = (call) => {
        const id = Number(/slots\/(\d+)/.exec(call.url)?.[1]);
        const signingUp = call.url.endsWith('sign-up');

        return json(200, { data: store(slot(id, 'Part', signingUp ? you : null, 9)) });
    };
    vi.stubGlobal('fetch', async (request: Request) => {
        const call = { url: request.url, method: request.method, body: request.method === 'GET' ? null : await request.json() };
        calls.push(call);

        return call.method === 'GET' ? json(200, { data: server }) : respond(call);
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

async function renderSheet(shown: JamSheet = sheet, yourParts?: { id: number; name: string }[]) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(shown.id), shown);

    if (yourParts) {
        queryClient.setQueryData(authKeys.me(), { id: 7, name: 'You', email: 'you@example.com', is_admin: false, is_guest: false, parts: yourParts });
    }

    await renderWithProviders(
        <UndoProvider>
            <JamSheetView jamId={shown.id} />
        </UndoProvider>,
        { queryClient },
    );

    return queryClient;
}

const writes = () => calls.filter((call) => call.method !== 'GET');

describe('JamSheetView', () => {
    it("filters the sets with pills: all, the ones you're on, and ones with open parts", async () => {
        const [early] = sheet.sets;
        const full = {
            ...early!,
            id: 2,
            name: 'Full house',
            songs: early!.songs.map((song) => ({
                ...song,
                id: 200 + song.id,
                slots: song.slots.map((one) => ({
                    ...one,
                    id: 500 + one.id,
                    person: { id: 9, name: 'Lee', kind: 'someone' as const, photo_url: null, attendance: null, is_here: false },
                })),
            })),
        };
        await renderSheet({ ...sheet, sets: [early!, full] });

        const pills = screen.getByRole('tablist', { name: 'Show' });
        expect(within(pills).getByRole('tab', { name: /^All sets, ?2$/ })).toHaveAttribute('aria-selected', 'true');

        await userEvent.click(within(pills).getByRole('tab', { name: /^Open parts/ }));
        expect(screen.getByRole('article', { name: 'Early doors' })).toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Full house' })).not.toBeInTheDocument();

        expect(screen.getByText('Showing open parts: 1 of 2.')).toBeInTheDocument();

        await userEvent.click(within(pills).getByRole('tab', { name: /^You’re on/ }));
        expect(screen.getByRole('article', { name: 'Early doors' })).toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Full house' })).not.toBeInTheDocument();

        // Under a filter, what's hidden and the way back (agreed 2026-12-26).
        expect(screen.getByText('Showing sets you’re on: 1 of 2.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'See all sets' }));
        expect(within(pills).getByRole('tab', { name: /^All sets/ })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('article', { name: 'Full house' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'See all sets' })).not.toBeInTheDocument();
    });

    it('shows only the songs with an open part you play under Parts you play, every such set open', async () => {
        const [early] = sheet.sets;
        const noKeys = { ...early!.songs[0]!, id: 12, title: 'Rehab', slots: [slot(21, 'Drums')] };
        const third = { ...early!, id: 3, name: 'Third set', songs: [{ ...noKeys, id: 31, slots: [slot(31, 'Drums')] }] };
        const second = { ...early!, id: 2, name: 'Second set', songs: [{ ...noKeys, id: 22 }] };
        await renderSheet({ ...sheet, sets: [{ ...early!, songs: [...early!.songs, noKeys] }, second, third] }, [{ id: 4, name: 'Keys' }]);

        // Three sets start folded; the filter opens the ones it keeps.
        await userEvent.click(within(screen.getByRole('tablist', { name: 'Show' })).getByRole('tab', { name: /^Parts you play, ?1$/ }));
        expect(screen.getByText(/Showing keys, the parts you play/)).toBeInTheDocument();
        const set = screen.getByRole('article', { name: 'Early doors' });
        expect(within(set).getByRole('button', { name: 'Early doors' })).toHaveAttribute('aria-expanded', 'true');
        expect(within(set).getByText('Valerie')).toBeInTheDocument();
        expect(within(set).queryByText('Rehab')).not.toBeInTheDocument();
        expect(within(set).getByText('2 songs')).toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Second set' })).not.toBeInTheDocument();
    });

    it('finds a set or a song from three sets up, opening the sets that match with only the songs that do', async () => {
        const [early] = sheet.sets;
        const rehab = { ...early!.songs[0]!, id: 12, title: 'Rehab', slots: [slot(21, 'Drums')] };
        const sets = [
            { ...early!, songs: [...early!.songs, rehab] },
            { ...early!, id: 2, name: 'Soul corner', songs: [{ ...rehab, id: 22 }] },
            { ...early!, id: 3, name: 'Funk hour', songs: [] },
        ];
        await renderSheet({ ...sheet, sets });

        const box = screen.getByRole('textbox', { name: 'Find a set or a song' });
        await userEvent.type(box, 'valer');
        const set = screen.getByRole('article', { name: 'Early doors' });
        expect(within(set).getByRole('button', { name: 'Early doors' })).toHaveAttribute('aria-expanded', 'true');
        expect(within(set).getByText('Valerie')).toBeInTheDocument();
        expect(within(set).queryByText('Rehab')).not.toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Soul corner' })).not.toBeInTheDocument();

        // A set's name finds the whole set.
        await userEvent.clear(box);
        await userEvent.type(box, 'soul');
        expect(within(screen.getByRole('article', { name: 'Soul corner' })).getByText('Rehab')).toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Early doors' })).not.toBeInTheDocument();

        await userEvent.clear(box);
        await userEvent.type(box, 'zzz');
        expect(screen.getByText('Nothing on this jam matches “zzz”.')).toBeInTheDocument();
    });

    it('heads the sets "Sets and songs", with headings that step down one level at a time (agreed 2026-12-29)', async () => {
        await renderSheet();

        expect(screen.getByRole('heading', { level: 2, name: 'Sets and songs' })).toBeInTheDocument();
        const levels = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((heading) => Number(heading.tagName[1]));
        expect(levels[0]).toBe(1);
        expect(levels).toContain(3);
        levels.forEach((level, index) => expect(level - (levels[index - 1] ?? 0)).toBeLessThanOrEqual(1));
    });

    it('has no search with fewer than three sets', async () => {
        await renderSheet();

        expect(screen.queryByRole('textbox', { name: 'Find a set or a song' })).not.toBeInTheDocument();
    });

    it('asks what you play under Parts you play when you have not said', async () => {
        const [early] = sheet.sets;
        await renderSheet({ ...sheet, sets: [early!, { ...early!, id: 2, name: 'Second set' }] }, []);

        await userEvent.click(within(screen.getByRole('tablist', { name: 'Show' })).getByRole('tab', { name: /^Parts you play/ }));
        expect(screen.getByRole('heading', { name: 'What do you play?' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Choose your parts' })).toHaveAttribute('href', '/you/about');
    });

    it('shows the jam, its sets and who is down, with problems in words', async () => {
        await renderSheet();

        expect(screen.getByRole('heading', { name: 'Friday jam' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Sat 9 Jan/ })).toHaveAttribute('aria-expanded', 'false');
        const set = screen.getByRole('article', { name: 'Early doors' });
        expect(within(set).getByRole('group', { name: 'Vocals, Priya, Not going' })).toBeInTheDocument();
        expect(within(set).getByRole('button', { name: 'Take your name off backing vocals on Valerie' })).toBeInTheDocument();
        expect(within(set).getByRole('button', { name: 'Take your name off bass on Valerie' })).toBeInTheDocument();
    });

    it('opens "Keys on Valerie is free" on a free part with no Cancel, and tapping the note again closes it with no sign-up (user decision 2027-01-01)', async () => {
        await renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for keys on Valerie' }));

        expect(writes()).toEqual([]);
        const line = screen.getByRole('group', { name: 'Keys on Valerie is free' });
        expect(screen.getByRole('button', { name: 'Sign up for keys on Valerie' })).toHaveAttribute('aria-expanded', 'true');
        expect(within(line).queryByRole('button', { name: 'Cancel' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Sign up for keys on Valerie' }));

        expect(screen.queryByRole('group', { name: 'Keys on Valerie is free' })).toBeNull();
        expect(writes()).toEqual([]);
    });

    it('signs you up with the version you saw', async () => {
        await renderSheet();

        await signUpFor('keys', 'Valerie');

        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/slots/4/sign-up'), method: 'POST', body: { version: 1 } }]);
        expect(await screen.findByRole('button', { name: 'Take your name off keys on Valerie' })).toBeInTheDocument();
    });

    it("ignores taps on a song's notes until the last one has saved, then sends the new version", async () => {
        let answer: () => void = () => undefined;
        const signedUp = respond;
        respond = (call) => new Promise((resolve) => (answer = () => resolve(signedUp(call) as Response)));
        await renderSheet();

        await signUpFor('keys', 'Valerie');
        await userEvent.click(await screen.findByRole('button', { name: 'Take your name off keys on Valerie' }));

        expect(writes()).toHaveLength(1);

        respond = signedUp;
        answer();
        const takeOff = await screen.findByRole('button', { name: 'Take your name off keys on Valerie' });
        await vi.waitFor(() => expect(takeOff.closest('[aria-busy]')).toBeNull());
        await userEvent.click(takeOff);
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off keys on Valerie' }));

        await vi.waitFor(() => expect(writes()).toHaveLength(2));
        expect(writes()[1]).toEqual({ url: expect.stringContaining('/api/v1/slots/4/take-name-off'), method: 'POST', body: { version: 9 } });
    });

    it('says who got there first and shows their name', async () => {
        respond = () =>
            json(409, {
                message: 'Sam got there first.',
                data: store(slot(4, 'Keys', { id: 5, name: 'Sam', kind: 'someone', photo_url: null, attendance: null, is_here: false }, 2)),
            });
        await renderSheet();

        await signUpFor('keys', 'Valerie');

        expect(await screen.findByText('Sam got there first.')).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Keys, Sam' })).toBeInTheDocument();
    });

    it('takes your name off the part you tap, keeps your others, and puts it back on Undo', async () => {
        await renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Take your name off bass on Valerie' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take my name off bass on Valerie' }));

        expect(await screen.findByText('Removed you from bass on Valerie')).toBeInTheDocument();
        expect(writes().map((call) => [call.url.replace(/.*\/slots\//, ''), call.body])).toEqual([['3/take-name-off', { version: 2 }]]);
        expect(screen.getByRole('button', { name: 'Take your name off backing vocals on Valerie' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(
            writes()
                .slice(1)
                .map((call) => call.url.replace(/.*\/slots\//, '')),
        ).toEqual(['3/sign-up']);
    });

    it('answers "Are you going?"', async () => {
        await renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Going' }));

        // Answered, the question folds to one line with a small Change.
        const line = screen.getByRole('group', { name: 'Are you going?' });
        expect(within(line).getByText('✓ Going')).toBeInTheDocument();
        expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/jams/3/attendance'), method: 'PUT', body: { status: 'coming' } }]);

        await userEvent.click(within(line).getByRole('button', { name: 'Change' }));
        expect(screen.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Not going' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('offers roughly when you will arrive, once you say Going, and never needs it', async () => {
        await renderSheet();

        await userEvent.click(screen.getByRole('button', { name: 'Going' }));

        // Agreed 2026-12-24: optional, half-hours after the start (no start time here, so 7pm when it goes live).
        const when = screen.getByRole('group', { name: 'Arriving around' });
        expect(
            within(when)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['The start', '7:30pm', '8pm', '8:30pm', '9pm', '9:30pm', '10pm', '10:30pm']);
        await userEvent.click(within(when).getByRole('button', { name: '9pm' }));

        expect(screen.queryByRole('group', { name: 'Arriving around' })).not.toBeInTheDocument();
        expect(within(screen.getByRole('group', { name: 'Are you going?' })).getByText('✓ Going · from about 9pm')).toBeInTheDocument();
        expect(writes().map((call) => call.body)).toEqual([{ status: 'coming' }, { status: 'coming', arriving_at: '21:00' }]);
    });
});

/** A free part takes two taps: the note, then Take it in the line it opens (user decision 2027-01-01). */
async function signUpFor(part: string, song: string): Promise<void> {
    await userEvent.click(screen.getByRole('button', { name: `Sign up for ${part} on ${song}` }));
    await userEvent.click(screen.getByRole('button', { name: `Take ${part} on ${song}` }));
}
