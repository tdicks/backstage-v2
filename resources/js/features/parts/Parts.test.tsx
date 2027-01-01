import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { filteredSets, orderedSets, PartsView, type PartsOrder } from './PartsView';
import type { OpenParts, OpenSet } from './queries';

// The fixtures' dates are in December 2026: past that, dates outside this year gain their year.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T12:00:00'));
});
afterEach(() => vi.useRealTimers());

const person = (id: number, name: string) => ({ id, name, kind: 'someone' as const, photo_url: null, attendance: null, is_here: false });
const slot = (slotId: number, partId: number, part: string) => ({ slot_id: slotId, version: 1, part_id: partId, part, short_part: null, interested: [], show_interest: true });
const jam = { id: 4, name: 'Friday jam', starts_on: '2027-01-08', day_word: 'tonight' as const };

function openSet(id: number, name: string, people: number, songs: OpenSet['songs'], onJam = true): OpenSet {
    return {
        id,
        name,
        run_by: person(100 + id, `Runner ${id}`),
        jam: onJam ? jam : null,
        people: Array.from({ length: people }, (_, index) => person(200 + id * 10 + index, `Player ${id}-${index}`)),
        songs,
        more_songs: 0,
    };
}

const data: OpenParts = {
    parts: [
        { id: 6, name: 'Keys', open: 2, is_yours: true },
        { id: 1, name: 'Vocals', open: 1, is_yours: true },
        { id: 5, name: 'Drums', open: 1, is_yours: false },
    ],
    sets: [
        openSet(1, 'Soul corner', 1, [{ id: 11, title: 'Hey Ya!', artist: 'OutKast', open: [slot(51, 6, 'Keys')] }]),
        openSet(2, "Priya's set", 3, [
            { id: 21, title: 'Superstition', artist: 'Stevie Wonder', open: [slot(52, 1, 'Vocals'), slot(53, 6, 'Keys'), slot(54, 5, 'Drums')] },
        ]),
        openSet(3, 'Motown medley', 2, [{ id: 31, title: 'My Girl', artist: 'The Temptations', open: [slot(55, 5, 'Drums')] }], false),
    ],
};

async function renderParts(order: PartsOrder = 'jam', part: number | null = null, path = '/parts') {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['open-parts'], data);
    await renderWithProviders(
        <UndoProvider>
            <PartsView part={part} order={order} onChange={() => {}} />
        </UndoProvider>,
        { queryClient, path },
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
    // jsdom has no scrollIntoView; the tests that watch scrolling add one.
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

describe('Parts you could play (agreed 2026-12-28)', () => {
    it('shows your parts by default, and one part at a time from the pills', () => {
        expect(filteredSets(data, null).map((set) => set.name)).toEqual(['Soul corner', "Priya's set"]);
        expect(filteredSets(data, null)[1]?.songs[0]?.open.map((each) => each.part)).toEqual(['Vocals', 'Keys']);
        expect(filteredSets(data, 5).map((set) => set.name)).toEqual(["Priya's set", 'Motown medley']);
    });

    it('puts the sets with most people first, or fewest, keeping jam order for ties', () => {
        expect(orderedSets(data.sets, 'most').map((set) => set.id)).toEqual([2, 3, 1]);
        expect(orderedSets(data.sets, 'fewest').map((set) => set.id)).toEqual([1, 3, 2]);
    });

    it('groups sets under their jam, then Looking for performers, with your parts first in the pills', async () => {
        await renderParts('jam', null);

        const pills = within(screen.getByRole('tablist', { name: 'Parts' })).getAllByRole('tab');
        expect(pills.map((pill) => pill.textContent)).toEqual(['Your parts, 3', 'Keys, 2', 'Vocals, 1', 'Drums, 1']);
        expect(screen.getByText('2 sets · 3 parts')).toBeInTheDocument();
        expect(
            within(screen.getByRole('region', { name: 'Friday jam · Fri 8 Jan 2027' }))
                .getAllByRole('article')
                .map((card) => card.getAttribute('aria-label')),
        ).toEqual(['Soul corner', "Priya's set"]);
        expect(within(screen.getByRole('list', { name: "On Priya's set" })).getAllByRole('link')).toHaveLength(3);
    });

    it('says each set’s jam when sorted by people', async () => {
        await renderParts('most', 5);

        expect(within(screen.getByRole('article', { name: 'Motown medley' })).getByText('Looking for performers')).toBeInTheDocument();
        expect(within(screen.getByRole('article', { name: "Priya's set" })).getByText('Friday jam, Fri 8 Jan 2027')).toBeInTheDocument();
    });

    it('opens at the set you came for from Home, and rings it', async () => {
        const scrolled: string[] = [];
        Element.prototype.scrollIntoView = function (this: Element) {
            scrolled.push(this.id);
        };
        await renderParts('jam', null, '/parts#set-2');

        await waitFor(() => expect(scrolled).toEqual(['parts-set-2']));
        expect(screen.getByRole('article', { name: "Priya's set" })).toHaveClass('set-arrived');
        expect(screen.getByRole('article', { name: 'Soul corner' })).not.toHaveClass('set-arrived');
    });

    it('stays at the top when the set has gone', async () => {
        const scrolled: string[] = [];
        Element.prototype.scrollIntoView = function (this: Element) {
            scrolled.push(this.id);
        };
        await renderParts('jam', null, '/parts#set-99');

        await screen.findByRole('article', { name: "Priya's set" });
        expect(scrolled).toEqual([]);
        expect(document.querySelector('.set-arrived')).toBeNull();
    });

    it('signs you up from the note, which stays where it is as yours, and Undo makes it free again', async () => {
        const calls = fakeApi(() => json(200, { data: { id: 53, version: 2 } }));
        await renderParts();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for keys on Superstition' }));
        await userEvent.click(screen.getByRole('button', { name: 'Take keys on Superstition' }));

        expect(await screen.findByRole('group', { name: 'Keys, You' })).toBeInTheDocument();
        expect(screen.getByRole('article', { name: "Priya's set" })).toBeInTheDocument();
        expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/53/sign-up'))?.body).toEqual({ version: 1 });

        await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(calls.find((call) => new URL(call.url).pathname.endsWith('/slots/53/take-name-off'))?.body).toEqual({ version: 2 }));
        expect(await screen.findByRole('button', { name: 'Sign up for keys on Superstition' })).toBeInTheDocument();
    });

    it('opens the sheet’s tray on a free note, with I’m interested, and one tray at a time (user decision 2027-01-01)', async () => {
        const calls = fakeApi(() => json(200, { data: { id: 53, version: 1 } }));
        await renderParts();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for keys on Superstition' }));
        expect(screen.getByRole('group', { name: 'Keys on Superstition is free' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for vocals on Superstition' }));
        expect(screen.queryByRole('group', { name: 'Keys on Superstition is free' })).toBeNull();
        expect(screen.getByRole('group', { name: 'Vocals on Superstition is free' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'I’m interested in vocals on Superstition' }));

        await waitFor(() => expect(calls.some((call) => call.method === 'POST' && new URL(call.url).pathname.endsWith('/slots/52/interest'))).toBe(true));
        expect(screen.getByRole('button', { name: /^Sign up for vocals on Superstition, You’re interested/ })).toBeInTheDocument();
        expect(await screen.findByText('You’re interested in vocals on Superstition')).toBeInTheDocument();
        expect(calls.some((call) => new URL(call.url).pathname.endsWith('/sign-up'))).toBe(false);
    });

    it('names ten people on a set at most, then links to Who’s playing', async () => {
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(['open-parts'], { ...data, sets: [openSet(1, 'Soul corner', 14, data.sets[0]!.songs)] });
        await renderWithProviders(
            <UndoProvider>
                <PartsView part={6} order="jam" onChange={() => {}} />
            </UndoProvider>,
            { queryClient, path: '/parts' },
        );

        expect(within(screen.getByRole('list', { name: 'On Soul corner' })).getAllByRole('link', { name: /^Player/ })).toHaveLength(10);
        expect(screen.getByRole('link', { name: 'All 14 playing ›' })).toHaveAttribute('href', '/sets/1/playing');
    });
});
