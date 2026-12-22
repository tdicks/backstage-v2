import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { songbookPageKeys, type SongbookSong, type SongbookTab, type SongPage } from './queries';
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
    const search = useSearch({ strict: false }) as { tab?: SongbookTab; q?: string };
    const navigate = useNavigate();

    if (pathname !== '/songbook') {
        return <BackLink to="/songbook" label="Songbook" />;
    }

    return (
        <SongbookView
            tab={search.tab ?? 'all'}
            search={search.q ?? ''}
            onChange={(next) =>
                void navigate({
                    to: '/songbook',
                    search: { ...(next.tab === 'all' ? {} : { tab: next.tab }), ...(next.search === '' ? {} : { q: next.search }) },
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
        suggestion: null,
        ...overrides,
    };
}

function page(overrides: Partial<SongPage> = {}): SongPage {
    return {
        id: 5,
        title: 'Superstition',
        artist: 'Stevie Wonder',
        duration_seconds: 266,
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
        players: [{ part: { id: 3, name: 'Bass' }, people: [{ id: 9, name: 'Kerry', kind: 'someone', attendance: null, is_here: false }] }],
        played: { count: 7, since: '2025-03-07T21:00:00Z', recent: [{ jam_id: 4, jam: 'Friday jam', set: 'Soul corner', played_at: '2026-10-03T21:00:00Z' }] },
        suggestion: null,
        you_suggested: false,
        your_sets: [],
        new_set_jam: null,
        tonight: null,
        abilities: { edit: false, mark_standard: false, suggest_standard: true },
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
    it('lists songs with how often they were played and what you can play, and switches tabs', async () => {
        const calls = fakeApi((call) => {
            const tab = new URL(call.url).searchParams.get('tab');
            const songs =
                tab === 'yours' ? [row({ id: 2, title: 'Rehab', is_standard: false, played_count: 0, last_played_at: null, your_parts: ['Bass'] })] : [row()];

            return json(200, {
                data: songs,
                meta: { counts: { all: 2, standards: 1, yours: 1, suggested: null, tonight: null }, tonight: null, last_page: 1 },
            });
        });
        await renderWithProviders(
            <UndoProvider>
                <SongbookHere />
            </UndoProvider>,
            { path: '/songbook' },
        );

        const valerie = await screen.findByRole('link', { name: /Valerie/ });
        expect(valerie).toHaveTextContent('Played 9 times · last');
        expect(within(valerie).getByText('Standard')).toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: /Suggested/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: /Here tonight/ })).not.toBeInTheDocument();
        expect(screen.getByText('3 know this song')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('tab', { name: /You can play/ }));

        expect(await screen.findByRole('link', { name: /Rehab/ })).toHaveTextContent('Never played');
        expect(screen.getByRole('button', { name: 'Bass: 1 can play this' })).toHaveAttribute('aria-pressed', 'true');
        expect(calls.some((call) => new URL(call.url).searchParams.get('tab') === 'yours')).toBe(true);
    });
});

describe('Coming back to the songbook', () => {
    it('keeps the tab and search after opening a song and going back', async () => {
        const calls = fakeApi(() =>
            json(200, {
                data: [row()],
                meta: { counts: { all: 2, standards: 1, yours: 1, suggested: null, tonight: null }, tonight: null, last_page: 1 },
            }),
        );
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

describe('Part badges in the songbook list', () => {
    async function renderList() {
        await renderWithProviders(
            <UndoProvider>
                <SongbookHere />
            </UndoProvider>,
            { path: '/songbook' },
        );
    }

    it('shows how many can play each part, and says you can play one when you tap it, with Undo', async () => {
        const calls = fakeApi((call) =>
            call.method === 'PUT'
                ? json(200, { data: page({ id: 1 }) })
                : json(200, {
                      data: [row()],
                      meta: { counts: { all: 1, standards: 1, yours: 1, suggested: null, tonight: null }, tonight: null, last_page: 1 },
                  }),
        );
        await renderList();

        const drums = await screen.findByRole('button', { name: 'Drums: 0 can play this' });
        expect(drums).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByRole('button', { name: 'Vocals: 2 can play this' })).toHaveAttribute('aria-pressed', 'false');

        await userEvent.click(drums);

        expect(await screen.findByText('You can play Valerie on drums')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

        await waitFor(() => expect(writes(calls)).toEqual(['PUT /api/v1/songs/1/my-parts', 'PUT /api/v1/songs/1/my-parts']));
        expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([{ part_ids: [3, 4] }, { part_ids: [3] }]);
    });

    it("shows a part's short name on its badge, keeping the full name for screen readers", async () => {
        fakeApi(() =>
            json(200, {
                data: [row({ parts: [{ id: 2, name: 'Lead guitar', short_name: 'Lead Gtr', can_play: 1, is_yours: false }] })],
                meta: { counts: { all: 1, standards: 1, yours: 1, suggested: null, tonight: null }, tonight: null, last_page: 1 },
            }),
        );
        await renderList();

        const badge = await screen.findByRole('button', { name: 'Lead guitar: 1 can play this' });
        expect(badge).toHaveTextContent('Lead Gtr1');
    });

    it('shows the badge as yours straight away, before the server answers', async () => {
        fakeApi((call) =>
            call.method === 'PUT'
                ? new Promise<Response>(() => {})
                : json(200, {
                      data: [row()],
                      meta: { counts: { all: 1, standards: 1, yours: 1, suggested: null, tonight: null }, tonight: null, last_page: 1 },
                  }),
        );
        await renderList();

        await userEvent.click(await screen.findByRole('button', { name: 'Drums: 0 can play this' }));

        expect(await screen.findByRole('button', { name: 'Drums: 1 can play this' })).toHaveAttribute('aria-pressed', 'true');
        // You already play bass on it, so you were counted already.
        expect(screen.getByText('3 know this song')).toBeInTheDocument();
    });

    it('lists what the people here tonight can play, and what each song still needs', async () => {
        fakeApi(() =>
            json(200, {
                data: [row({ can_play: 2 })],
                meta: {
                    counts: { all: 1, standards: 1, yours: 1, suggested: null, tonight: 1 },
                    tonight: { jam_id: 4, name: 'Friday jam', people: 11, counting: 'here' },
                    last_page: 1,
                },
            }),
        );
        await renderList();

        await userEvent.click(await screen.findByRole('tab', { name: /Here tonight/ }));

        expect(await screen.findByText(/Songs the 11 people here tonight can play, most first/)).toBeInTheDocument();
        expect(screen.getByText('2 here know this song')).toBeInTheDocument();
        expect(screen.getByText('needs drums')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Drums: 0 here can play this' })).toBeInTheDocument();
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

    it('shows who knows this song and when it was played', async () => {
        fakeApi(() => json(200, { data: page() }));
        await renderSong(page());

        expect(within(screen.getByRole('region', { name: 'Who knows this song' })).getByText('Kerry')).toBeInTheDocument();
        expect(screen.queryByText(/tonight/)).not.toBeInTheDocument();
        expect(within(screen.getByRole('region', { name: 'Played' })).getByText('7')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Friday jam · Soul corner' })).toBeInTheDocument();
    });

    it("marks who's at tonight's jam, and a part nobody there can play", async () => {
        const tonight = page({ tonight: { counting: 'here', person_ids: [9] } });
        fakeApi(() => json(200, { data: tonight }));
        await renderSong(tonight);

        const who = screen.getByRole('region', { name: 'Who knows this song' });
        expect(within(who).getByText('Kerry').parentElement).toHaveTextContent('Kerryhere');
        expect(within(who).getByText('nobody here tonight')).toBeInTheDocument();
        expect(within(who).getByText('Vocals')).toBeInTheDocument();
    });

    it('lets a member suggest it as a standard', async () => {
        const calls = fakeApi((call) =>
            json(200, {
                data: page({
                    you_suggested: call.method === 'POST',
                    abilities: { edit: false, mark_standard: false, suggest_standard: call.method !== 'POST' },
                }),
            }),
        );
        await renderSong(page());

        await userEvent.click(screen.getByRole('button', { name: 'Suggest as a standard' }));

        expect(await screen.findByText('Suggested · waiting for an admin')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['POST /api/v1/songs/5/suggestions']);
    });

    it('lets an admin mark it as a standard, and adds it to one of your sets', async () => {
        const admin = page({
            abilities: { edit: true, mark_standard: true, suggest_standard: true },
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

        await userEvent.click(screen.getByRole('button', { name: 'Mark as a standard' }));
        expect(await screen.findByText('Superstition is a standard')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Not a standard' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '+ Add to one of your sets' }));
        expect(screen.getByRole('button', { name: 'Heavy hour: already on it' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Add to Soul corner' })).toHaveTextContent('also on Heavy hour there');
        await userEvent.click(screen.getByRole('button', { name: 'Add to Soul corner' }));

        expect(await screen.findByText('Added Superstition to Soul corner · also on Heavy hour')).toBeInTheDocument();
        expect(writes(calls)).toEqual(['PUT /api/v1/songs/5/standard', 'POST /api/v1/sets/7/songs']);
    });
});
