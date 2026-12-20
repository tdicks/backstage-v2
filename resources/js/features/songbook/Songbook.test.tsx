import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { songbookPageKeys, type SongbookSong, type SongPage } from './queries';
import { SongbookView } from './SongbookView';
import { SongPageView } from './SongPageView';

afterEach(() => {
    vi.unstubAllGlobals();
});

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

            return json(200, { data: songs, meta: { counts: { all: 2, standards: 1, yours: 1, suggested: null }, last_page: 1 } });
        });
        await renderWithProviders(
            <UndoProvider>
                <SongbookView />
            </UndoProvider>,
            { path: '/songbook' },
        );

        const valerie = await screen.findByRole('link', { name: /Valerie/ });
        expect(valerie).toHaveTextContent('Played 9 times · last');
        expect(within(valerie).getByText('Standard')).toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: /Suggested/ })).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('tab', { name: /You can play/ }));

        expect(await screen.findByRole('link', { name: /Rehab/ })).toHaveTextContent('Never played');
        expect(screen.getByText('Bass')).toBeInTheDocument();
        expect(calls.some((call) => new URL(call.url).searchParams.get('tab') === 'yours')).toBe(true);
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

    it('shows who can play it and when it was played', async () => {
        fakeApi(() => json(200, { data: page() }));
        await renderSong(page());

        expect(within(screen.getByRole('region', { name: 'Who can play it' })).getByText('Kerry')).toBeInTheDocument();
        expect(within(screen.getByRole('region', { name: 'Played' })).getByText('7')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Friday jam · Soul corner' })).toBeInTheDocument();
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
