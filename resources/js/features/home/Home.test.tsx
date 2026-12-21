import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { authKeys, type Me } from '@/features/auth/queries';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { HomeView } from './HomeView';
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
        gaps: { total: 0, shown: [] },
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

describe('Needs you', () => {
    it('answers an ask for your part in place, and Undo takes it back', async () => {
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(home({ needs_you: [swapAsk, slotAsk] }));

        expect(screen.getByRole('heading', { name: /Needs you/ })).toHaveTextContent('Needs you2');
        expect(screen.getAllByText("Priya's set · Friday jam")).toHaveLength(2);

        await userEvent.click(screen.getByRole('button', { name: 'Let Sam have bass' }));

        expect(screen.getByText('You let Sam have bass on Valerie')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: /Needs you/ })).toHaveTextContent('Needs you1');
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

    it('shows no Needs you box when nothing needs you, just your next jam', async () => {
        fakeApi(() => json(200, {}));
        await renderHome(
            home({
                next_jam: {
                    id: 4,
                    name: 'Friday jam',
                    starts_on: '2027-01-08',
                    start_time: '20:00',
                    venue_name: "The Fiddler's",
                    status: 'upcoming',
                    is_taking_names: true,
                    sets_count: 3,
                    free_parts_count: 0,
                    played_songs_count: 0,
                    featured_sets: [],
                    your_song_count: 2,
                    your_attendance: 'coming',
                    is_here: false,
                    can_check_in: false,
                },
                your_parts: [
                    { slot_id: 1, part: 'Bass', song: 'Valerie', set_id: 2, set: "Priya's set", is_your_set: false },
                    { slot_id: 2, part: 'Vocals', song: 'Black Dog', set_id: 3, set: 'Soul corner', is_your_set: true },
                ],
            }),
        );

        expect(screen.queryByRole('heading', { name: /needs you/i })).not.toBeInTheDocument();
        expect(screen.getByText("Fri 8 Jan 2027 · 8pm · The Fiddler's · You're going")).toBeInTheDocument();
        expect(screen.getByText('Your set')).toBeInTheDocument();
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
        await renderHome(home({ since: [{ id: 1, text: 'Priya removed you from keys on Valerie', jam_id: 4, song_id: null, set_id: null, created_at: new Date().toISOString() }] }));

        expect(screen.getByRole('link', { name: 'Priya removed you from keys on Valerie' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

        await waitFor(() => expect(posted(calls, '/home/seen')).toBe(true));
    });
});

describe('Parts you could play', () => {
    it('puts your name down in one tap, with Undo', async () => {
        const calls = fakeApi(() => json(200, slotBack));
        await renderHome(
            home({
                gaps: {
                    total: 4,
                    shown: [
                        {
                            slot_id: 5,
                            version: 2,
                            part: 'Bass',
                            song: 'Superstition',
                            set_id: 2,
                            set: "Priya's set",
                            jam_id: 4,
                            jam: 'Friday jam',
                            starts_on: '2027-01-08',
                        },
                    ],
                },
            }),
        );

        expect(screen.getByText('and 3 more on the sheets')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Put your name down for bass on Superstition' }));
        expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/sign-up'))?.body).toEqual({ version: 2 });

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/5/take-name-off'))?.body).toEqual({ version: 3 }));
    });
});
