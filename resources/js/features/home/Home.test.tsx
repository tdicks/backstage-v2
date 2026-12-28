import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { authKeys, type Me } from '@/features/auth/queries';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { HomeView, peopleInWords } from './HomeView';
import type { Home, NeedsYou } from './queries';

const swapAsk: NeedsYou = {
    kind: 'swap-ask',
    id: 31,
    slot_id: 5,
    from: 'Sam',
    part: 'Bass',
    song: 'Valerie',
    set_id: 2,
    set: "Priya's set",
    jam_id: 4,
    jam: 'Friday jam',
    would_free: null,
};

const slotAsk: NeedsYou = { ...swapAsk, kind: 'slot-ask', id: 12, slot_id: 6, from: 'Priya', part: 'Keys', song: 'Superstition' };

function home(changes: Partial<Home> = {}): Home {
    return {
        needs_you: [],
        next_jam: null,
        your_parts: [],
        gaps: { total: 0, sets: [] },
        since: [],
        ...changes,
    };
}

const slotBack = { data: { id: 5, version: 3 } };

async function renderHome(value: Home) {
    await renderWithProviders(
        <UndoProvider>
            <HomeView home={value} />
        </UndoProvider>,
    );
}

const posted = (calls: Call[], path: string) => calls.some((call) => call.method === 'POST' && new URL(call.url).pathname.endsWith(path));

afterEach(() => vi.unstubAllGlobals());

describe('The greeting', () => {
    it('says hey to you by your first name', async () => {
        fakeApi(() => json(200, {}));
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(authKeys.me(), { name: 'Sam Rivera' } as Me);
        await renderWithProviders(
            <UndoProvider>
                <HomeView home={home({})} />
            </UndoProvider>,
            { queryClient },
        );

        expect(screen.getByRole('heading', { level: 1, name: 'Hey, Sam' })).toBeInTheDocument();
    });
});

describe('Requests', () => {
    it('answers an ask for your part in place, and Undo takes it back', async () => {
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(home({ needs_you: [swapAsk, slotAsk] }));

        expect(screen.getByRole('heading', { name: /Requests/ })).toHaveTextContent('Requests2');
        expect(screen.getAllByText(/^Priya's set · Friday jam ·/, { selector: 'p' })).toHaveLength(2);
        expect(screen.getAllByRole('link', { name: 'See the set' })[0]).toHaveAttribute('href', '/sets/2');

        await userEvent.click(screen.getByRole('button', { name: 'Let Sam have bass' }));

        expect(screen.getByText('You let Sam have bass on Valerie')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: /Requests/ })).toHaveTextContent('Requests1');
        await waitFor(() => expect(posted(calls, '/swap-asks/31/accept')).toBe(true));

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(posted(calls, '/swap-asks/31/take-back')).toBe(true));
        expect(screen.getByRole('button', { name: 'Let Sam have bass' })).toBeInTheDocument();
    });

    it('says yes to playing a part', async () => {
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(home({ needs_you: [slotAsk] }));

        await userEvent.click(screen.getByRole('button', { name: "I'll play it" }));

        expect(await screen.findByText("You're on keys for Superstition", { selector: 'p' })).toBeInTheDocument();
        expect(posted(calls, '/slot-asks/12/accept')).toBe(true);
    });

    it('puts the ask back if the answer could not be sent', async () => {
        fakeApi(() => json(409, { message: 'This part changed. Have another look.', data: { id: 5 } }));
        await renderHome(home({ needs_you: [swapAsk] }));

        await userEvent.click(screen.getByRole('button', { name: 'Keep bass' }));

        expect(await screen.findByText('This part changed. Have another look.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Keep bass' })).toBeInTheDocument();
    });

    it('shows no Requests when nothing needs you, just your next jam', async () => {
        fakeApi(() => json(200, {}));
        await renderHome(
            home({
                next_jam: friday({
                    going: { count: 14, people: [{ person: priya, arriving_at: null }] },
                    your_sets: [
                        { id: 2, name: 'Soul corner', run_by: 'Jo', place: 1, songs: [{ id: 7, title: 'Respect', parts: ['Bass'] }] },
                        { id: 3, name: 'Heavy hour', run_by: null, place: 2, songs: [{ id: 8, title: 'Paranoid', parts: ['Vocals'] }] },
                    ],
                }),
            }),
        );

        expect(screen.queryByRole('heading', { name: /requests/i })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Friday jam/ })).toHaveAttribute('href', '/jams/4');
        expect(screen.getByText('✓ Going')).toBeInTheDocument();
        expect(screen.getByText('14 going')).toBeInTheDocument();
        // Your songs fold down in place, under their sets (agreed 2026-12-24).
        const yours = screen.getByRole('button', { name: 'You’re on 2 songs' });
        expect(yours).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Respect')).not.toBeInTheDocument();
        await userEvent.click(yours);
        const soul = screen.getByRole('list', { name: 'Soul corner' });
        expect(soul).toHaveTextContent('Respect');
        expect(soul).toHaveTextContent('Bass');
        expect(screen.getByText('Jo’s set · 1st up')).toBeInTheDocument();
        expect(screen.getByText('your set · 2nd up')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Show on jam page' })).toHaveAttribute('href', '/jams/4?show=yours');
    });
});

const priya = { id: 8, name: 'Priya', kind: 'someone', photo_url: null, attendance: 'coming', is_here: false } as const;

function friday(changes: Partial<NonNullable<Home['next_jam']>> = {}): NonNullable<Home['next_jam']> {
    return {
        id: 4,
        name: 'Friday jam',
        starts_on: '2027-01-08',
        start_time: '20:00',
        day_word: 'tonight',
        end_time: null,
        venue_name: "The Fiddler's",
        status: 'upcoming',
        is_taking_names: true,
        sets_count: 3,
        free_parts_count: 0,
        played_songs_count: 0,
        featured_sets: [],
        your_song_count: 2,
        your_played_song_count: 0,
        your_attendance: 'coming',
        your_arriving_at: null,
        is_here: false,
        can_check_in: false,
        going: null,
        your_sets: [],
        ...changes,
    };
}

describe('Next jam', () => {
    it('asks "Are you going?" like the sheet does, and folds once answered', async () => {
        const calls = fakeApi(() => new Response(null, { status: 204 }));
        await renderHome(
            home({ next_jam: friday({ your_attendance: null, your_song_count: 0, going: { count: 3, people: [{ person: priya, arriving_at: null }] } }) }),
        );

        expect(screen.getByRole('heading', { name: 'Next jam' })).toBeInTheDocument();
        expect(screen.getByText('Sign-ups open')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Going' }));

        await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && new URL(call.url).pathname.endsWith('/jams/4/attendance'))).toBe(true));
        expect(screen.queryByRole('button', { name: /You’re on/ })).not.toBeInTheDocument();
    });

    it("offers I'm here on the night, in place of the question", async () => {
        fakeApi(() => json(200, {}));
        await renderHome(home({ next_jam: friday({ status: 'in_session', can_check_in: true, going: { count: 3, people: [] } }) }));

        expect(screen.getByRole('heading', { name: 'Tonight' })).toBeInTheDocument();
        expect(screen.getByText('On now')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'I’m here' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Going' })).not.toBeInTheDocument();
    });
});

describe('An empty Home', () => {
    it('says no jams are on yet', async () => {
        fakeApi(() => json(200, {}));
        await renderHome(home());

        expect(screen.getByText('No jams on the sheet yet. The next one will show here.')).toBeInTheDocument();
    });
});

describe('Notifications', () => {
    it('lists what changed and clears it', async () => {
        const calls = fakeApi(() => new Response(null, { status: 204 }));
        await renderHome(
            home({
                since: [
                    {
                        id: 1,
                        text: 'Priya removed you from keys on Valerie',
                        bold: ['Priya', 'keys', 'Valerie'],
                        jam_id: 4,
                        song_id: null,
                        set_id: null,
                        created_at: new Date().toISOString(),
                    },
                ],
            }),
        );

        const notice = screen.getByRole('link', { name: 'Priya removed you from keys on Valerie' });
        expect([...notice.querySelectorAll('b')].map((bold) => bold.textContent)).toEqual(['Priya', 'keys', 'Valerie']);
        await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

        await waitFor(() => expect(posted(calls, '/home/seen')).toBe(true));
    });

    it('shows the latest three, then the rest on "2 more"', async () => {
        fakeApi(() => json(200, {}));
        const notice = (id: number) => ({
            id,
            text: `Notice ${id}`,
            bold: [],
            jam_id: null,
            song_id: null,
            set_id: null,
            created_at: new Date().toISOString(),
        });
        await renderHome(home({ since: [1, 2, 3, 4, 5].map(notice) }));

        expect(screen.getByText('Notice 3')).toBeInTheDocument();
        expect(screen.queryByText('Notice 4')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: '2 more' }));
        expect(screen.getByText('Notice 5')).toBeInTheDocument();
    });
});

describe('Parts you could play (agreed 2026-12-28)', () => {
    const person = (id: number, name: string) => ({ id, name, kind: 'someone' as const, photo_url: null, attendance: null, is_here: false });
    const gaps: Home['gaps'] = {
        total: 9,
        sets: [
            {
                id: 2,
                name: "Priya's set",
                run_by: person(1, 'Priya Shah'),
                jam: { id: 4, name: 'Friday jam', starts_on: '2027-01-08', day_word: 'tonight' },
                people: [person(1, 'Priya Shah'), person(2, 'Sam Reid'), person(3, 'Dee Walsh'), person(4, 'Ollie Park')],
                songs: [
                    { id: 21, title: 'Superstition', artist: 'Stevie Wonder', open: [{ slot_id: 5, version: 2, part_id: 3, part: 'Bass', short_part: null }] },
                ],
                more_songs: 1,
            },
            {
                id: 3,
                name: 'Motown medley',
                run_by: null,
                jam: null,
                people: [],
                songs: [
                    { id: 31, title: 'My Girl', artist: 'The Temptations', open: [{ slot_id: 6, version: 1, part_id: 3, part: 'Bass', short_part: null }] },
                ],
                more_songs: 0,
            },
        ],
    };

    it('says who is on each set in first names', () => {
        expect(peopleInWords([])).toBe('Nobody playing yet');
        expect(peopleInWords([{ name: 'Priya Shah' }])).toBe('Priya');
        expect(peopleInWords([{ name: 'Priya Shah' }, { name: 'Sam Reid' }])).toBe('Priya and Sam');
        expect(peopleInWords([{ name: 'Priya Shah' }, { name: 'Sam Reid' }, { name: 'Dee Walsh' }])).toBe('Priya, Sam and 1 other');
    });

    it('groups parts by set, links to them all, and names the jam only when it is not your next one', async () => {
        await renderHome(home({ gaps }));

        expect(screen.getByRole('link', { name: 'All 9 ›' })).toHaveAttribute('href', '/parts');
        expect(screen.getByRole('link', { name: /Priya's set/ })).toHaveAttribute('href', '/parts#set-2');
        expect(screen.getByText('Priya, Sam and 2 others')).toBeInTheDocument();
        expect(screen.getByText('Friday jam, Fri 8 Jan 2027')).toBeInTheDocument();
        expect(screen.getByText('Looking for performers')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '1 more song' })).toHaveAttribute('href', '/parts#set-2');
    });

    it("unfolds a set's faces to the names on their own, apart from the set's link", async () => {
        await renderHome(home({ gaps }));

        const toggle = screen.getByRole('button', { name: 'Priya, Sam and 2 others' });
        await userEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByRole('link', { name: 'Ollie Park' })).toHaveAttribute('href', '/people/4');
        expect(screen.queryByRole('link', { name: /playing ›/ })).toBeNull();
    });

    it('stops at ten names, then links to Who’s playing', async () => {
        const crowd = { ...gaps.sets[0]!, people: Array.from({ length: 22 }, (_, index) => person(index + 1, `Player ${index + 1}`)) };
        await renderHome(home({ gaps: { total: 9, sets: [crowd] } }));

        await userEvent.click(screen.getByRole('button', { name: 'Player, Player and 20 others' }));
        expect(screen.getAllByRole('link', { name: /^Player / })).toHaveLength(10);
        expect(screen.getByRole('link', { name: 'All 22 playing ›' })).toHaveAttribute('href', '/sets/2/playing');
    });

    it('signs you up from the note, which stays put as yours, and Undo makes it free again', async () => {
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(home({ gaps }));

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for bass on Superstition' }));
        expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/sign-up'))?.body).toEqual({ version: 2 });
        expect(await screen.findByRole('group', { name: 'Bass, You' })).toBeInTheDocument();

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/take-name-off'))?.body).toEqual({ version: 3 }));
    });
});
