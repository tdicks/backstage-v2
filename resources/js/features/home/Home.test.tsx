import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { authKeys, type Me } from '@/features/auth/queries';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { HomeView, peopleInWords } from './HomeView';
import { homeKeys, type Home, type NeedsYou } from './queries';

// The fixtures' dates are in December 2026: past that, dates outside this year gain their year.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T12:00:00'));
});
afterEach(() => vi.useRealTimers());

const swapAsk: NeedsYou = {
    kind: 'swap-ask',
    id: 31,
    slot_id: 5,
    version: 1,
    is_still_free: false,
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
        earlier: [],
        last_visit_at: null,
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

    it('offers a free part you said you were interested in: Take it, or Not interested now (agreed 2026-12-21)', async () => {
        const freePart: NeedsYou = { ...swapAsk, kind: 'free-part', id: 5, slot_id: 5, version: 3, from: null, part: 'Drums' };
        const calls = fakeApi(() => json(200, { ...slotBack, version: 4 }));
        await renderHome(home({ needs_you: [freePart, slotAsk] }));

        expect(screen.getByRole('heading', { name: /Requests/ })).toHaveTextContent('Requests1');
        expect(screen.getByText(/is free\. You said you might play it\./)).toHaveTextContent('Drums on Valerie is free. You said you might play it.');

        await userEvent.click(screen.getByRole('button', { name: 'Take drums on Valerie' }));
        await waitFor(() => expect(posted(calls, '/slots/5/sign-up')).toBe(true));
        expect(calls.find((call) => call.url.endsWith('/slots/5/sign-up'))?.body).toEqual({ version: 3 });
        expect(screen.getByText("You're on drums for Valerie", { selector: 'p' })).toBeInTheDocument();
    });

    it('says still free when it was already free when you said so', async () => {
        const freePart: NeedsYou = { ...swapAsk, kind: 'free-part', id: 5, slot_id: 5, version: 3, from: null, part: 'Keys', is_still_free: true };
        fakeApi(() => json(200, slotBack));
        await renderHome(home({ needs_you: [freePart] }));

        expect(screen.getByText(/still free/)).toHaveTextContent('Keys on Valerie is still free. You said you might play it.');
    });

    it('says Not interested now, with Undo', async () => {
        const freePart: NeedsYou = { ...swapAsk, kind: 'free-part', id: 5, slot_id: 5, version: 3, from: null, part: 'Drums' };
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(home({ needs_you: [freePart] }));

        await userEvent.click(screen.getByRole('button', { name: 'Not interested now' }));
        await waitFor(() => expect(calls.some((call) => call.method === 'DELETE' && call.url.endsWith('/slots/5/interest'))).toBe(true));
        expect(screen.getByText('Not interested in drums on Valerie now', { selector: 'p' })).toBeInTheDocument();

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(posted(calls, '/slots/5/interest')).toBe(true));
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
        found_by: null,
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

describe('Notifications (a timeline since 2026-12-29)', () => {
    const notice = (id: number, changes: Partial<Home['since'][number]> = {}): Home['since'][number] => ({
        id,
        text: `Notice ${id}`,
        bold: [],
        jam_id: null,
        song_id: null,
        set_id: null,
        who: null,
        set: null,
        jam: null,
        is_your_set: false,
        created_at: new Date().toISOString(),
        ...changes,
    });

    it('shows what’s new since your last visit, with who did it and what it’s about, then Earlier', async () => {
        fakeApi(() => new Response(null, { status: 204 }));
        const visited = new Date();
        visited.setHours(9, 5, 0, 0);
        await renderHome(
            home({
                last_visit_at: visited.toISOString(),
                since: [
                    notice(2, {
                        text: 'Priya signed up for lead guitar on Enter Sandman',
                        bold: ['Priya', 'lead guitar', 'Enter Sandman'],
                        set_id: 7,
                        who: { name: 'Priya', photo_url: null },
                        set: 'Heavy hour',
                        jam: 'Friday jam',
                        is_your_set: true,
                    }),
                    notice(1, { text: 'Friday jam moved to Sat 2 Jan', jam_id: 4, jam: 'Friday jam' }),
                ],
                earlier: [notice(0, { text: 'Sam removed you from bass on Paranoid', who: { name: 'Sam', photo_url: null }, set: 'Pop hour', jam: 'Friday jam' })],
            }),
        );

        expect(screen.getByRole('heading', { level: 3, name: 'Since your last visit · 09:05' })).toBeInTheDocument();
        const signUp = screen.getByRole('link', { name: 'Priya signed up for lead guitar on Enter Sandman' });
        expect([...signUp.querySelectorAll('b')].map((bold) => bold.textContent)).toEqual(['Priya', 'lead guitar', 'Enter Sandman']);
        expect(signUp.closest('li')).toHaveTextContent('Your set · Heavy hour');
        expect(screen.getByRole('link', { name: 'Friday jam moved to Sat 2 Jan' }).closest('li')).toHaveTextContent('Friday jam');
        expect(screen.getByRole('heading', { level: 3, name: 'Earlier' })).toBeInTheDocument();
        expect(screen.getByText('Sam removed you from bass on Paranoid').closest('li')).toHaveTextContent('Pop hour · Friday jam');
        expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    });

    it('marks what it showed as seen on leaving Home, up to the newest one', async () => {
        const calls = fakeApi(() => new Response(null, { status: 204 }));
        const { unmount } = await renderWithProviders(
            <UndoProvider>
                <HomeView home={home({ since: [notice(9), notice(8)] })} />
            </UndoProvider>,
        );
        expect(posted(calls, '/home/seen')).toBe(false);

        unmount();

        await waitFor(() => expect(calls.filter((call) => new URL(call.url).pathname.endsWith('/home/seen')).map((call) => call.body)).toContainEqual({ up_to: 9 }));
    });

    it('moves what it showed under Earlier straight away on leaving, without waiting for the server', async () => {
        fakeApi(() => new Promise<Response>(() => undefined));
        const queryClient = createTestQueryClient();
        const shown = home({ since: [notice(9), notice(8)], earlier: [notice(2)] });
        queryClient.setQueryData(homeKeys.home(), shown);
        const { unmount } = await renderWithProviders(
            <UndoProvider>
                <HomeView home={shown} />
            </UndoProvider>,
            { queryClient },
        );

        unmount();

        await waitFor(() => expect(queryClient.getQueryData<Home>(homeKeys.home())?.since).toEqual([]));
        expect(queryClient.getQueryData<Home>(homeKeys.home())?.earlier.map((each) => each.id)).toEqual([9, 8, 2]);
    });

    it('marks them seen when the app is put away too', async () => {
        const calls = fakeApi(() => new Response(null, { status: 204 }));
        await renderHome(home({ since: [notice(3)] }));
        const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

        document.dispatchEvent(new Event('visibilitychange'));

        await waitFor(() => expect(posted(calls, '/home/seen')).toBe(true));
        visibility.mockRestore();
    });

    it('shows the latest five new ones, then the rest on "2 more"', async () => {
        fakeApi(() => json(200, {}));
        await renderHome(home({ since: [1, 2, 3, 4, 5, 6, 7].map((id) => notice(id)) }));

        expect(screen.getByText('Notice 5')).toBeInTheDocument();
        expect(screen.queryByText('Notice 6')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: '2 more' }));
        expect(screen.getByText('Notice 7')).toBeInTheDocument();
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
                    { id: 21, title: 'Superstition', artist: 'Stevie Wonder', reason: 'You know this song', open: [{ slot_id: 5, version: 2, part_id: 3, part: 'Bass', short_part: null, interested: [], show_interest: true }] },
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
                    { id: 31, title: 'My Girl', artist: 'The Temptations', open: [{ slot_id: 6, version: 1, part_id: 3, part: 'Bass', short_part: null, interested: [], show_interest: true }] },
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

    it('says why a song suits you in a bubble from its ?, closed by a tap anywhere or Esc, and has no ? when there’s no reason (user decision 2026-12-31)', async () => {
        await renderHome(home({ gaps }));
        const why = within(screen.getByRole('list', { name: "Songs in Priya's set" })).getByRole('button', { name: 'Why Superstition is suggested' });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        await userEvent.click(why);
        expect(why).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByRole('tooltip')).toHaveTextContent('You know this song');
        expect(why).toHaveAccessibleDescription('You know this song');
        await userEvent.click(document.body);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        await userEvent.click(why);
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        expect(why).toHaveFocus();
        expect(within(screen.getByRole('list', { name: 'Songs in Motown medley' })).queryByRole('button', { name: /is suggested/ })).toBeNull();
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
        await userEvent.click(screen.getByRole('button', { name: 'Take bass on Superstition' }));
        expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/sign-up'))?.body).toEqual({ version: 2 });
        expect(await screen.findByRole('group', { name: 'Bass, You' })).toBeInTheDocument();

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/take-name-off'))?.body).toEqual({ version: 3 }));
    });
});
