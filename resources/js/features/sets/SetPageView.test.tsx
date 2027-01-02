import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { JamSheetView } from '@/features/sheet/JamSheetView';
import { sheetKeys, type JamSheet, type JamSummary, type SheetSet } from '@/features/sheet/queries';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { renderSetPage } from '@/lib/test/renderSetPage';
import { SetPageView } from './SetPageView';
import { SetsView } from './SetsView';

// The fixtures' dates are in December 2026: past that, dates outside this year gain their year.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T12:00:00'));
});
afterEach(() => vi.useRealTimers());

const you = { id: 7, name: 'Sam', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;
const jo = { id: 8, name: 'Jo Bloggs', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;

function plannedSet(overrides: Partial<SheetSet> = {}): SheetSet {
    return {
        id: 5,
        version: 1,
        name: 'Soul corner',
        aimed_at: null,
        is_featured: false,
        mark: null,
        free_jam: null,
        is_taking_names: false,
        is_taking_names_on_set: true,
        is_looking_for_performers: false,
        description: null,
        owner: you,
        helpers: [jo],
        edit_as: null,
        is_planned: true,
        jam_id: null,
        abilities: {
            manage: true,
            rename: true,
            manage_helpers: true,
            hand_over: true,
            leave: false,
            tick_off: false,
            ask_to_play: false,
            reset_played: false,
            put_on_jam: true,
            take_off_jam: false,
            feature: false,
            aim: false,
            look_for_performers: false,
        },
        songs: [
            {
                id: 11,
                song_id: 1011,
                title: 'Respect',
                artist: 'Aretha Franklin',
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

function jam(id: number, name: string, startsOn: string, status: JamSummary['status'] = 'upcoming'): JamSummary {
    return {
        id,
        name,
        starts_on: startsOn,
        start_time: null,
        day_word: 'tonight',
        end_time: null,
        venue_name: null,
        status,
        is_taking_names: true,
        sets_count: 0,
        played_songs_count: 0,
        featured_sets: [],
        your_song_count: 0,
        your_played_song_count: 0,
        your_attendance: null,
        your_arriving_at: null,
        is_here: false,
        can_check_in: false,
        going: null,
        your_sets: [],
        found_by: null,
    };
}

/** Friday jam's sheet with these sets on it. */
function fridayJam(sets: SheetSet[]): JamSheet {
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
        host: null,
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        going: { count: 0, people: [] },
        abilities: {
            set_attendance: false,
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

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('A planned set', () => {
    it('heads the songs "Songs" at the desk heading size, with headings that step down one level at a time (agreed 2026-12-29)', async () => {
        const set = plannedSet();
        fakeApi(() => json(200, { data: set }));
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        expect(await screen.findByRole('heading', { level: 2, name: 'Songs' })).toHaveClass('text-section');
        const levels = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((heading) => Number(heading.tagName[1]));
        expect(levels[0]).toBe(1);
        expect(levels).toContain(3);
        levels.forEach((level, index) => expect(level - (levels[index - 1] ?? 0)).toBeLessThanOrEqual(1));
    });

    it('shows who can see it, and puts it on the jam you pick', async () => {
        const set = plannedSet();
        const calls = fakeApi((call) => {
            if (call.url.endsWith('/sets/5') && call.method === 'GET') {
                return json(200, { data: set });
            }

            if (call.url.endsWith('/jams/3')) {
                return json(200, { data: fridayJam([{ ...set, is_planned: false, jam_id: 3, is_taking_names: true }]) });
            }

            if (call.url.includes('/jams') && call.method === 'GET') {
                return json(200, {
                    data: [jam(4, 'Jazz night', '2027-01-16'), jam(3, 'Friday jam', '2027-01-09'), jam(2, 'Last jam', '2026-12-01', 'finished')],
                    abilities: { add_jam: false },
                });
            }

            return json(200, { data: { ...set, is_planned: false, jam_id: 3 } });
        });
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        expect(await screen.findByText('Only you and Jo can see this set until scheduled')).toBeInTheDocument();
        // The name reads as plain text on the page; it's changed in Options.
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Soul corner');
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.getByText('Planned', { selector: 'span' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'About Soul corner' })).toHaveTextContent('Not scheduled yet');
        expect(screen.getByText('Respect')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Set options' }));
        expect(screen.queryByRole('button', { name: /^Sign-ups/ })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Which jam is this set for?Not scheduled yet' }));

        // Said once: each jam a plain row, then one confirm line (user decision 2027-01-02).
        const list = await screen.findByRole('list', { name: 'Schedule for a jam' });
        const jams = within(list).getAllByRole('button');
        expect(jams.map((button) => button.textContent)).toEqual(['Sat 9 Jan 2027 · Friday jam›', 'Sat 16 Jan 2027 · Jazz night›']);

        await userEvent.click(jams[0]!);
        expect(writes(calls)).toEqual([]);
        expect(screen.getByText('Schedule Soul corner for Friday jam?')).toBeInTheDocument();
        await userEvent.click(within(list).getByRole('button', { name: 'Schedule' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/sets/5/jam']));
        expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ jam_id: 3 });

        // Still its page, now on the jam.
        expect(await screen.findByText('Scheduled Soul corner for Friday jam')).toBeInTheDocument();
        expect(await screen.findByRole('link', { name: 'Friday jam' })).toBeInTheDocument();
        expect(screen.getByText('Sign-ups open')).toBeInTheDocument();
        expect(screen.queryByText(/can see this set until scheduled/)).not.toBeInTheDocument();
    });
});

describe('Look for performers (agreed 2026-12-26)', () => {
    it('pins a planned set up for everyone from its options, with Undo, and says so beside its name', async () => {
        const set = { ...plannedSet(), abilities: { ...plannedSet().abilities, look_for_performers: true } };
        let isLooking = false;
        const calls = fakeApi((call) => {
            if (call.method === 'PATCH') {
                isLooking = (call.body as { is_looking_for_performers: boolean }).is_looking_for_performers;
            }

            return json(200, { data: { ...set, is_looking_for_performers: isLooking } });
        });
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        await userEvent.click(await screen.findByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: 'Who can see this set?Only the people on this set' }));
        await userEvent.click(screen.getByRole('button', { name: 'Look for performers' }));

        expect(await screen.findByText('Soul corner is looking for performers')).toBeInTheDocument();
        expect(await screen.findByText('Looking for performers', { selector: 'span' })).toBeInTheDocument();
        expect(screen.getByText('Everyone can see this set and sign up')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PATCH').map((call) => (call.body as Record<string, unknown>).is_looking_for_performers)).toEqual([
                true,
                false,
            ]),
        );
    });
});

describe('A planned set deleted by someone else', () => {
    it("says it isn't here any more once its page hears", async () => {
        let isGone = false;
        fakeApi((call) =>
            isGone
                ? json(404, { message: 'Not found.' })
                : json(200, call.url.includes('/jams') ? { data: [], abilities: { add_jam: false } } : { data: plannedSet() }),
        );
        const queryClient = createTestQueryClient();
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5', queryClient },
        );
        expect(await screen.findByText('Respect')).toBeInTheDocument();

        isGone = true;
        await queryClient.refetchQueries({ queryKey: sheetKeys.jam(-5) });

        expect(await screen.findByText("This set isn't here any more.")).toBeInTheDocument();
    });
});

describe('A set on a jam', () => {
    it("says why a set can't come off its jam once a song on it has been played, rather than hiding the row", async () => {
        const base = plannedSet();
        const set = plannedSet({
            is_planned: false,
            jam_id: 3,
            abilities: { ...base.abilities, put_on_jam: false, take_off_jam: false },
            songs: base.songs.map((song, index) => (index === 0 ? { ...song, played_at: '2026-12-24T21:00:00Z' } : song)),
        });
        fakeApi((call) => json(200, { data: call.url.endsWith('/sets/5') ? set : fridayJam([set]) }));
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        const about = await screen.findByRole('region', { name: 'About Soul corner' });
        await userEvent.click(within(about).getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: 'Which jam is this set for?Friday jam · stays on, songs played' }));
        expect(screen.getByText('Once anything on a set has been played or skipped, the set stays on its jam.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Unschedule' })).not.toBeInTheDocument();
    });

    it('has the same page: its name and status on the desk, where it sits, and its songs from the jam', async () => {
        const opener = plannedSet({ id: 4, name: 'Openers', is_planned: false, jam_id: 3, is_taking_names: true, songs: [] });
        const set = plannedSet({
            is_planned: false,
            jam_id: 3,
            is_taking_names: true,
            description: 'Soul and funk, nothing too fast.',
            abilities: { ...plannedSet().abilities, put_on_jam: false, take_off_jam: true },
        });
        const sheet = fridayJam([opener, set]);
        let current = set;
        const calls = fakeApi((call) => {
            if (call.method === 'DELETE') {
                sheet.sets = [opener];
                current = { ...set, is_planned: true, jam_id: null, is_taking_names: false };

                return json(200, { data: current });
            }

            if (call.url.endsWith('/sets/5')) {
                return json(200, { data: current });
            }

            return json(200, { data: sheet });
        });
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        const about = await screen.findByRole('region', { name: 'About Soul corner' });
        // No place for members: the order is the host's and admins' (user decision 2027-01-01).
        expect(about).toHaveTextContent(/Friday jamSat 9 Jan 2027Your set/);
        expect(about).toHaveTextContent('Soul and funk, nothing too fast.');
        expect(about).toHaveTextContent('Your set, with Jo Bloggs');
        expect(within(about).getByRole('link', { name: 'Friday jam' })).toHaveAttribute('href', '/jams/3');
        expect(screen.getByText('Sign-ups open')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Songs' })).toBeInTheDocument();
        expect(within(screen.getByRole('article', { name: 'Soul corner' })).getByText('Respect')).toBeInTheDocument();
        expect(screen.queryByText('Openers')).not.toBeInTheDocument();

        await userEvent.click(within(about).getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: 'Which jam is this set for?Friday jam' }));
        expect(screen.getByText('Or take this set off Friday jam. The songs and names stay.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Unschedule' }));

        expect(await screen.findByText('Unscheduled Soul corner')).toBeInTheDocument();
        expect(await screen.findByText('Planned', { selector: 'span' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'About Soul corner' })).toHaveTextContent('Not scheduled yet');
        expect(writes(calls)).toEqual(['DELETE /api/v1/sets/5/jam']);
    });

    it('moves a set straight to another jam coming up, with Undo (user decision 2027-01-02)', async () => {
        const set = plannedSet({
            is_planned: false,
            jam_id: 3,
            is_taking_names: true,
            abilities: { ...plannedSet().abilities, put_on_jam: false, take_off_jam: true },
        });
        let current = set;
        const calls = fakeApi((call) => {
            if (call.method === 'PUT') {
                const to = (call.body as { jam_id: number }).jam_id;
                current = { ...set, jam_id: to };

                return json(200, { data: current });
            }

            if (call.url.includes('/jams?') || call.url.endsWith('/jams')) {
                return json(200, {
                    data: [jam(3, 'Friday jam', '2027-01-09'), jam(4, 'Jazz night', '2027-01-16'), jam(2, 'Last jam', '2026-12-01', 'finished')],
                    abilities: { add_jam: false },
                });
            }

            if (call.url.endsWith('/sets/5')) {
                return json(200, { data: current });
            }

            return json(200, { data: fridayJam([current]) });
        });
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        const about = await screen.findByRole('region', { name: 'About Soul corner' });
        await userEvent.click(within(about).getByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Which jam is this set for\?Friday jam/ }));
        const choices = await screen.findByRole('list', { name: 'Move to another jam' });
        // Only other jams coming up: not this one, not a finished one.
        expect(
            within(choices)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['Sat 16 Jan 2027 · Jazz night›']);

        await userEvent.click(within(choices).getByRole('button', { name: /Jazz night/ }));
        expect(screen.getByText('Move Soul corner to Jazz night? Names on parts go with it.')).toBeInTheDocument();
        await userEvent.click(within(choices).getByRole('button', { name: 'Move' }));
        expect(await screen.findByText('Moved Soul corner to Jazz night')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/sets/5/jam', 'PUT /api/v1/sets/5/jam']));
        expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([{ jam_id: 4 }, { jam_id: 3 }]);
    });

    it('is opened from "Manage set ›" on the jam', async () => {
        const set = plannedSet({ is_planned: false, jam_id: 3, is_taking_names: true });
        fakeApi(() => json(200, { data: fridayJam([set]) }));
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(sheetKeys.jam(3), fridayJam([set]));
        await renderWithProviders(
            <UndoProvider>
                <JamSheetView jamId={3} />
            </UndoProvider>,
            { queryClient },
        );

        expect(await screen.findByRole('link', { name: 'Manage Soul corner' })).toHaveAttribute('href', '/sets/5');
    });
});

describe('Choosing who plays on a planned set', () => {
    it('lets the people running it tap a free part to put themselves or someone else on', async () => {
        const bass = {
            id: 21,
            version: 1,
            part: { id: 3, name: 'Bass', short_name: null },
            person: null,
            asks: [],
            swap_asks: [],
            interested: [],
            abilities: { sign_up: true, swap_to: false, take_name_off: false, ask_to_swap: false, show_interest: false },
            ask_to_swap_refusal: null,
            would_free: [],
        };
        const set = plannedSet({ songs: [{ ...plannedSet().songs[0]!, slots: [bass] }] });
        fakeApi((call) => {
            if (call.url.endsWith('/sets/5')) {
                return json(200, { data: set });
            }

            return json(200, call.url.includes('/jams') ? { data: [], abilities: { add_jam: false } } : { data: [] });
        });
        await renderWithProviders(
            <UndoProvider>
                <SetPageView setId={5} />
            </UndoProvider>,
            { path: '/sets/5' },
        );

        await userEvent.click(await screen.findByRole('button', { name: "Who's playing bass on Respect?" }));

        const line = screen.getByRole('group', { name: "Who's playing bass?" });
        expect(within(line).getByRole('button', { name: 'Me' })).toBeInTheDocument();
    });
});

describe('Taking a set off its jam', () => {
    it('takes it off its jam back to planned from its page, and puts it back on Undo', async () => {
        const set = plannedSet({
            is_planned: false,
            jam_id: 3,
            is_taking_names: true,
            abilities: { ...plannedSet().abilities, put_on_jam: false, take_off_jam: true, feature: false, aim: false, look_for_performers: false },
        });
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
            host: null,
            your_attendance: null,
            your_arriving_at: null,
            your_check_in: null,
            door: null,
            going: { count: 0, people: [] },
            abilities: {
                set_attendance: false,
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
        let current = set;
        const calls = fakeApi((call) => {
            if (call.method === 'DELETE') {
                sheet.sets = [];
                current = { ...set, is_planned: true, jam_id: null, abilities: { ...set.abilities, put_on_jam: true, take_off_jam: false } };

                return json(200, { data: current });
            }

            if (call.method === 'PUT') {
                sheet.sets = [set];
                current = set;

                return json(200, { data: set });
            }

            if (call.url.endsWith('/sets/5')) {
                return json(200, { data: current });
            }

            if (call.url.includes('/jams?') || call.url.endsWith('/jams')) {
                return json(200, { data: [], abilities: { add_jam: false } });
            }

            return json(200, { data: sheet });
        });
        await renderSetPage(structuredClone(sheet));

        await userEvent.click(await screen.findByRole('button', { name: 'Set options' }));
        await userEvent.click(screen.getByRole('button', { name: /^Which jam is this set for\?Friday jam/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Unschedule' }));

        expect(await screen.findByText('Unscheduled Soul corner')).toBeInTheDocument();
        expect(await screen.findByText('Planned', { selector: 'span' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['DELETE /api/v1/sets/5/jam', 'PUT /api/v1/sets/5/jam']));
        expect(await screen.findByRole('link', { name: 'Friday jam' })).toBeInTheDocument();
    });

    it("keeps a planned set's songs on its page: the Sets card is a summary that opens it", async () => {
        const listed = {
            id: 5,
            name: 'Soul corner',
            description: 'Classic soul.',
            aimed_at: null,
            is_featured: false,
            mark: null,
            free_jam: null,
            is_taking_names: false,
            when: 'planned',
            role: 'plays',
            jam: null,
            place: null,
            run_by: 'Jo',
            helpers: [],
            song_count: 1,
            played_count: 0,
            songs: [{ id: 11, title: 'Respect', part_count: 2, free_parts: ['Bass'], your_parts: ['Drums'], notes: [] }],
        };
        fakeApi(() => json(200, { data: [listed], meta: { past_count: 0, planned_count: 1 } }));
        await renderWithProviders(
            <UndoProvider>
                <SetsView filter="yours" onFilterChange={() => {}} />
            </UndoProvider>,
            { path: '/sets' },
        );

        const link = await screen.findByRole('link', { name: 'Soul corner, planned' });
        expect(link).toHaveAttribute('href', '/sets/5');
        const card = screen.getByRole('article', { name: 'Soul corner' });
        expect(card).toHaveTextContent('Classic soul.');
        expect(screen.getByRole('region', { name: 'Planned' })).toHaveTextContent('Not scheduled yet. Only the people on a set can see the set.');
        expect(card).not.toHaveTextContent('Not scheduled yet');
        expect(card).toHaveTextContent('1 song');
        expect(card).toHaveTextContent('You’re on 1 song');
        expect(within(card).queryByText('Respect')).not.toBeInTheDocument();
        // Not taking names yet: no jam, so no "open parts" and no "Sign-ups closed" either.
        expect(card).not.toHaveTextContent(/open part|closed/i);
    });
});
