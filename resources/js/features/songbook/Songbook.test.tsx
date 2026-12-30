import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { songbookPageKeys, type SongbookOrder, type SongbookSong, type SongbookTab, type SongPage } from './queries';
import { SongbookView } from './SongbookView';
import { SongPageView } from './SongPageView';

afterEach(() => {
    vi.unstubAllGlobals();
});

/**
 * The songbook as its route shows it (tab and search in the address), and a song's page with its
 * back link, so going to a song and back can be tested.
 */
function SongbookHere() {
    const pathname = useRouterState({ select: (state) => state.location.pathname });
    const search = useSearch({ strict: false }) as { tab?: SongbookTab; q?: string; order?: SongbookOrder };
    const navigate = useNavigate();

    if (pathname !== '/songbook') {
        return <BackLink to="/songbook" label="Songbook" />;
    }

    return (
        <SongbookView
            tab={search.tab ?? 'all'}
            search={search.q ?? ''}
            order={search.order ?? 'az'}
            onChange={(next) =>
                void navigate({
                    to: '/songbook',
                    search: {
                        ...(next.tab === 'all' ? {} : { tab: next.tab }),
                        ...(next.search === '' ? {} : { q: next.search }),
                        ...(next.order === 'az' ? {} : { order: next.order }),
                    },
                    replace: true,
                })
            }
        />
    );
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${new URL(call.url).pathname}`);

function row(overrides: Partial<SongbookSong> = {}): SongbookSong {
    return {
        id: 1,
        title: 'Valerie',
        artist: 'Amy Winehouse',
        is_standard: true,
        played_count: 9,
        last_played_at: '2026-11-14T21:40:00Z',
        your_parts: [],
        can_play: 3,
        parts: [
            { id: 1, name: 'Vocals', short_name: null, can_play: 2, is_yours: false },
            { id: 3, name: 'Bass', short_name: null, can_play: 1, is_yours: true },
            { id: 4, name: 'Drums', short_name: null, can_play: 0, is_yours: false },
        ],
        sort_letter: 'V',
        artist_song_count: null,
        ...overrides,
    };
}

/** A page of the list as the API sends it. */
function listOf(songs: SongbookSong[], meta: Record<string, unknown> = {}) {
    return json(200, {
        data: songs,
        meta: {
            counts: { all: 2, standards: 1, yours: 1, tonight: null },
            tonight: null,
            letters: [...new Set(songs.map((song) => song.sort_letter))].filter(Boolean).map((letter) => ({ letter, page: 1 })),
            total: songs.length,
            last_page: 1,
            ...meta,
        },
    });
}

function page(overrides: Partial<SongPage> = {}): SongPage {
    return {
        id: 5,
        title: 'Superstition',
        artist: 'Stevie Wonder',
        duration_seconds: 266,
        year: null,
        genres: [],
        is_standard: false,
        added_by: null,
        lyrics_url: 'https://genius.com/search?q=Superstition',
        tab_url: 'https://www.songsterr.com/?pattern=Superstition',
        play_url: '#',
        usual_parts: [
            { id: 1, name: 'Vocals' },
            { id: 3, name: 'Bass' },
        ],
        your_parts: [],
        offered_parts: [{ id: 3, name: 'Bass' }],
        players: [{ part: { id: 3, name: 'Bass' }, people: [{ id: 9, name: 'Kerry', kind: 'someone', photo_url: null, attendance: null, is_here: false }] }],
        played: { count: 7, since: '2025-03-07T21:00:00Z', sets: [{ set_id: 40, jam_id: 4, jam: 'Friday jam', set: 'Soul corner', played_at: '2026-10-03T21:00:00Z' }] },
        coming_up: [],
        your_sets: [],
        new_set_jam: null,
        tonight: null,
        abilities: { edit: false, mark_standard: false },
        ...overrides,
    };
}

async function renderSong(song: SongPage) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(songbookPageKeys.song(song.id), song);
    await renderWithProviders(
        <UndoProvider>
            <SongPageView songId={song.id} />
        </UndoProvider>,
        { queryClient },
    );
}

describe('The songbook list', () => {
    async function renderList() {
        await renderWithProviders(
            <UndoProvider>
                <SongbookHere />
            </UndoProvider>,
            { path: '/songbook' },
        );
    }

    it('lists songs on a card per letter, with how often each was performed, who knows it and what you play', async () => {
        const calls = fakeApi((call) => {
            const tab = new URL(call.url).searchParams.get('tab');

            return tab === 'yours'
                ? listOf([row({ id: 2, title: 'Rehab', is_standard: false, played_count: 0, can_play: 1, your_parts: ['Bass'], sort_letter: 'R' })])
                : listOf([
                      row({
                          id: 2,
                          title: 'Rehab',
                          is_standard: false,
                          played_count: 1,
                          can_play: 0,
                          your_parts: ['Bass', 'Lead guitar', 'Vocals'],
                          sort_letter: 'R',
                      }),
                      row(),
                  ]);
        });
        await renderList();

        const valerie = await screen.findByRole('link', { name: /Valerie/ });
        expect(valerie).toHaveTextContent('Performed 9 times · 3 know this');
        expect(valerie).not.toHaveTextContent('You play');
        expect(within(valerie).getByText('Standard')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Rehab/ })).toHaveTextContent('Performed once · nobody knows this✓ You play bass, lead guitar and vocals');
        expect(within(screen.getByRole('list', { name: 'Songs under V' })).getByRole('link', { name: /Valerie/ })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'R' })).toBeInTheDocument();
        expect(screen.getByText('2 songs')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /can play this/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: /Suggested/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: /Here tonight/ })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('tab', { name: /You can play/ }));

        expect(await screen.findByRole('link', { name: /Rehab/ })).toHaveTextContent('Never performed · 1 know this✓ You play bass');
        expect(calls.some((call) => new URL(call.url).searchParams.get('tab') === 'yours')).toBe(true);
    });

    it('changes the order from the word beside the count, keeping it in the address', async () => {
        const calls = fakeApi((call) =>
            new URL(call.url).searchParams.get('order') === 'artist'
                ? listOf([
                      row({ id: 1, title: 'Rehab', sort_letter: 'A', artist_song_count: 2 }),
                      row({ id: 2, title: 'Valerie', sort_letter: 'A', artist_song_count: 2 }),
                      row({ id: 3, title: 'Creep', artist: 'Radiohead', sort_letter: 'R', artist_song_count: 1 }),
                  ])
                : listOf([row()]),
        );
        await renderList();

        const order = await screen.findByRole('button', { name: 'Order: A–Z' });
        expect(order).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(order);
        await userEvent.click(within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name: 'Artist' }));

        expect(await screen.findByRole('heading', { name: 'Amy Winehouse 2 songs' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Radiohead 1 song' })).toBeInTheDocument();
        const amy = screen.getByRole('list', { name: 'Songs by Amy Winehouse' });
        expect(within(amy).getAllByRole('link')).toHaveLength(2);
        // Under the artist's heading, the row leaves the artist out.
        expect(within(amy).queryByText('Amy Winehouse')).not.toBeInTheDocument();
        expect(screen.queryByRole('group', { name: 'Order' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Order: Artist' })).toBeInTheDocument();
        expect(calls.some((call) => new URL(call.url).searchParams.get('order') === 'artist')).toBe(true);

        await userEvent.click(screen.getByRole('link', { name: /Creep/ }));
        await userEvent.click(await screen.findByRole('button', { name: 'Songbook' }));

        expect(await screen.findByRole('button', { name: 'Order: Artist' })).toBeInTheDocument();
    });

    it('darkens the figure the list is sorted by, on one card with no letters', async () => {
        fakeApi(() => listOf([row({ sort_letter: null })], { letters: [] }));
        await renderWithProviders(
            <UndoProvider>
                <SongbookView tab="all" search="" order="played" onChange={() => {}} />
            </UndoProvider>,
        );

        const performed = await screen.findByText('Performed 9 times');
        expect(performed.className).toContain('text-ink');
        expect(performed.parentElement).toHaveTextContent('Performed 9 times · 3 know this');
        expect(screen.queryByText('3 know this', { selector: '.text-ink' })).not.toBeInTheDocument();
        expect(screen.getByRole('list', { name: 'Songs' })).toBeInTheDocument();
        expect(screen.queryByRole('navigation', { name: 'Jump to a letter' })).not.toBeInTheDocument();
    });

    it('jumps to a letter, loading the pages before it first', async () => {
        const scrolledTo: string[] = [];
        Element.prototype.scrollIntoView = function (this: Element) {
            scrolledTo.push(this.id);
        };
        const calls = fakeApi((call) =>
            new URL(call.url).searchParams.get('page') === '2'
                ? listOf([row({ id: 3, title: 'Zombie', sort_letter: 'Z' })], { page: 2, last_page: 2, letters: [] })
                : listOf([row()], {
                      last_page: 2,
                      letters: [
                          { letter: 'V', page: 1 },
                          { letter: 'Z', page: 2 },
                      ],
                  }),
        );
        await renderList();

        await userEvent.click(within(await screen.findByRole('navigation', { name: 'Jump to a letter' })).getByRole('button', { name: 'Jump to Z' }));

        expect(await screen.findByRole('link', { name: /Zombie/ })).toBeInTheDocument();
        await waitFor(() => expect(scrolledTo).toEqual(['songbook-letter-Z']));
        expect(calls.filter((call) => new URL(call.url).searchParams.get('page') === '2')).toHaveLength(1);
    });

    it('lists what the people here tonight know, and what each song still needs', async () => {
        fakeApi(() =>
            listOf([row({ can_play: 2, your_parts: ['Bass'] }), row({ id: 2, title: 'Rehab', can_play: 9, parts: [] })], {
                counts: { all: 1, standards: 1, yours: 1, tonight: 1 },
                tonight: { jam_id: 4, name: 'Friday jam', people: 11, counting: 'here' },
            }),
        );
        await renderList();

        await userEvent.click(await screen.findByRole('tab', { name: /Here tonight/ }));

        expect(await screen.findByText('Counting the 11 people here.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Valerie/ })).toHaveTextContent('2 here know this · needs drums✓ You play bass');
        expect(screen.getByRole('link', { name: /Rehab/ })).toHaveTextContent('9 here know this · full band');
    });
});

describe('Coming back to the songbook', () => {
    it('keeps the tab and search after opening a song and going back', async () => {
        const calls = fakeApi(() => listOf([row()]));
        await renderWithProviders(
            <UndoProvider>
                <SongbookHere />
            </UndoProvider>,
            { path: '/songbook' },
        );

        await userEvent.click(await screen.findByRole('tab', { name: /Standards/ }));
        await userEvent.type(screen.getByRole('textbox', { name: 'Find a song' }), 'val');
        await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.get('search') === 'val')).toBe(true));

        await userEvent.click(await screen.findByRole('link', { name: /Valerie/ }));
        await userEvent.click(await screen.findByRole('button', { name: 'Songbook' }));

        expect(await screen.findByRole('textbox', { name: 'Find a song' })).toHaveValue('val');
        expect(screen.getByRole('tab', { name: /Standards/ })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('link', { name: /Valerie/ })).toBeInTheDocument();
    });

    it('opens the songbook from a song page that was opened directly', async () => {
        fakeApi(() => json(200, {}));
        await renderWithProviders(<SongbookHere />, { path: '/songbook/1' });

        expect(screen.getByRole('link', { name: 'Songbook' })).toHaveAttribute('href', '/songbook');
    });
});

describe("A song's page", () => {
    it('says what you can play on it, with Undo', async () => {
        const calls = fakeApi((call) => {
            const body = call.body as { part_ids?: number[] } | null;

            return json(200, { data: page({ your_parts: body?.part_ids ?? [] }) });
        });
        await renderSong(page());

        expect(screen.queryByRole('button', { name: /another part/i })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Bass' }));

        expect(await screen.findByText('You can play Superstition on bass')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Bass' })).toHaveAttribute('aria-pressed', 'true');

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/songs/5/my-parts', 'PUT /api/v1/songs/5/my-parts']));
        expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([{ part_ids: [3] }, { part_ids: [] }]);
    });

    it('says its genres and year first among its facts, and only what’s known', async () => {
        fakeApi(() => json(200, { data: page({ genres: ['Soul & Funk', 'Pop'], year: 1972 }) }));
        await renderSong(page({ genres: ['Soul & Funk', 'Pop'], year: 1972 }));

        expect(await screen.findByText('Soul & Funk, Pop · 1972')).toBeInTheDocument();
    });

    it('says the year alone when no genre is known', async () => {
        fakeApi(() => json(200, { data: page({ year: 1972 }) }));
        await renderSong(page({ year: 1972 }));

        expect(await screen.findByText('1972')).toBeInTheDocument();
    });

    it('leaves the line out until its genres or year are known', async () => {
        fakeApi(() => json(200, { data: page() }));
        await renderSong(page());

        expect(await screen.findByRole('region', { name: 'About Superstition' })).not.toHaveTextContent(/·/);
    });

    it('shows who knows this song, with names that open their cards, and the sets it was played in', async () => {
        fakeApi(() => json(200, { data: page() }));
        await renderSong(page());

        expect(within(screen.getByRole('region', { name: 'Who knows this song' })).getByRole('link', { name: 'Kerry' })).toHaveAttribute('href', '/people/9');
        expect(screen.queryByText(/tonight/)).not.toBeInTheDocument();
        const sets = screen.getByRole('region', { name: 'Sets' });
        expect(sets).toHaveTextContent('Played 7 times since Mar 2025');
        expect(within(sets).getByRole('link', { name: /Soul corner/ })).toHaveAttribute('href', '/sets/40');
        expect(within(sets).getByRole('link', { name: /Soul corner/ })).toHaveTextContent('Friday jam');
    });

    it('lists the sets coming up, then the last five played with See all unfolding the rest (agreed 2026-12-29)', async () => {
        const played = Array.from({ length: 7 }, (_, index) => ({
            set_id: 50 + index,
            jam_id: 4,
            jam: 'Friday jam',
            set: `Set ${index + 1}`,
            played_at: '2026-10-03T21:00:00Z',
        }));
        const busy = page({
            played: { count: 7, since: '2025-03-07T21:00:00Z', sets: played },
            coming_up: [
                { set_id: 8, set: 'Heavy hour', jam_id: 4, jam: 'January jam', starts_on: '2027-01-08' },
                { set_id: 9, set: 'Soul corner', jam_id: null, jam: null, starts_on: null },
            ],
        });
        fakeApi(() => json(200, { data: busy }));
        await renderSong(busy);

        const sets = screen.getByRole('region', { name: 'Sets' });
        expect(within(sets).getByRole('heading', { level: 3, name: 'Coming up' })).toBeInTheDocument();
        expect(within(sets).getByRole('link', { name: /Heavy hour/ })).toHaveTextContent('January jam');
        expect(within(sets).getByRole('link', { name: /Soul corner/ })).toHaveTextContent('Planned · not on a jam yet');
        expect(within(sets).getAllByRole('link', { name: /^Set / })).toHaveLength(5);

        await userEvent.click(within(sets).getByRole('button', { name: 'See all 7' }));

        expect(within(sets).getAllByRole('link', { name: /^Set / })).toHaveLength(7);
        expect(within(sets).queryByRole('button', { name: 'See all 7' })).not.toBeInTheDocument();
    });

    it('says when a song is on no sets yet, and leaves fixing it to the back office', async () => {
        const fresh = page({ played: { count: 0, since: null, sets: [] }, abilities: { edit: true, mark_standard: false } });
        fakeApi(() => json(200, { data: fresh }));
        await renderSong(fresh);

        expect(screen.getByRole('region', { name: 'Sets' })).toHaveTextContent('Not on any sets yet.');
        expect(screen.getByRole('heading', { level: 1, name: 'Superstition' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Superstition|Stevie Wonder/ })).not.toBeInTheDocument();
        expect(screen.queryByText(/Parts for this song/)).not.toBeInTheDocument();
    });

    it("marks who's at tonight's jam, and a part nobody there can play", async () => {
        const tonight = page({ tonight: { counting: 'here', person_ids: [9], day_word: 'tonight' } });
        fakeApi(() => json(200, { data: tonight }));
        await renderSong(tonight);

        const who = screen.getByRole('region', { name: 'Who knows this song' });
        expect(within(who).getByText('Kerry').parentElement).toHaveTextContent('KerryHere');
        expect(within(who).getByText('nobody here tonight')).toBeInTheDocument();
        expect(within(who).getByText('Vocals')).toBeInTheDocument();
    });

    it('has no way to suggest a standard (removed 2026-12-29)', async () => {
        await renderSong(page());

        expect(screen.queryByRole('button', { name: /standard/ })).not.toBeInTheDocument();
        expect(screen.queryByText(/Suggested/)).not.toBeInTheDocument();
    });

    it('leaves marking standards to the back office for admins, and adds it to one of your sets', async () => {
        const admin = page({
            abilities: { edit: true, mark_standard: true },
            your_sets: [
                { id: 7, name: 'Soul corner', jam_id: 4, jam: 'Friday jam', starts_on: '2027-01-09', is_on_it: false, also_on: 'Heavy hour' },
                { id: 8, name: 'Heavy hour', jam_id: 4, jam: 'Friday jam', starts_on: '2027-01-09', is_on_it: true, also_on: null },
            ],
        });
        const calls = fakeApi((call) => {
            if (call.url.includes('/sets/7/songs')) {
                return json(200, { data: { id: 7, songs: [{ id: 70, title: 'Superstition' }] } });
            }

            return json(200, { data: { ...admin, is_standard: call.method === 'PUT' } });
        });
        await renderSong(admin);

        expect(screen.queryByRole('button', { name: /standard/ })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '+ Add to one of your sets' }));
        expect(screen.getByRole('button', { name: 'Heavy hour: already on the set' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Add to Soul corner' })).toHaveTextContent('also on Heavy hour there');
        await userEvent.click(screen.getByRole('button', { name: 'Add to Soul corner' }));

        expect(await screen.findByText('Added Superstition to Soul corner · also on Heavy hour')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/sets/7/songs']);
    });
});
