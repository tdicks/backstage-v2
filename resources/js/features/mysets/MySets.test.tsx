import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, json } from '@/features/sheet/testServer';
import { renderWithProviders } from '@/lib/test/render';
import { MySetsView } from './MySetsView';
import type { MySet } from './queries';

afterEach(() => {
    vi.unstubAllGlobals();
});

function mySet(overrides: Partial<MySet> = {}): MySet {
    return {
        id: 1,
        name: 'Funk hour',
        when: 'tonight',
        role: 'runs',
        jam: { id: 4, name: 'Friday jam', starts_on: '2026-12-20' },
        place: { state: 'to_come', place: 3 },
        run_by: null,
        helpers: [],
        song_count: 2,
        played_count: 0,
        songs: [
            { id: 11, title: 'Superstition', part_count: 3, free_parts: ['Drums'], your_parts: ['Keys'] },
            { id: 12, title: 'Valerie', part_count: 3, free_parts: [], your_parts: [] },
        ],
        ...overrides,
    };
}

async function renderMySets(sets: MySet[], pastCount = 0) {
    fakeApi(() => json(200, { data: sets, meta: { past_count: pastCount } }));
    await renderWithProviders(<MySetsView />, { path: '/my-sets' });
}

describe('My sets', () => {
    it("shows tonight's sets with their place, what's free on yours and your parts on others'", async () => {
        await renderMySets([
            mySet({ helpers: ['Sam'] }),
            mySet({
                id: 2,
                name: "Priya's set",
                role: 'plays',
                run_by: 'Priya',
                place: { state: 'on_now', place: 1 },
                songs: [
                    { id: 21, title: 'Rehab', part_count: 4, free_parts: ['Drums'], your_parts: ['Bass', 'Backing vocals'] },
                    { id: 22, title: 'Back to Black', part_count: 4, free_parts: [], your_parts: [] },
                ],
            }),
        ]);

        const tonight = await screen.findByRole('list', { name: 'Tonight · Friday jam' });
        const funk = within(tonight).getByRole('link', { name: 'Funk hour, Friday jam' });
        expect(funk).toHaveAttribute('href', '/jams/4#set-1');
        expect(funk).toHaveTextContent('Friday jam · tonight · 3rd up');
        expect(within(funk).getByText('You run it')).toBeInTheDocument();
        expect(within(funk).getByText('Sam helps')).toBeInTheDocument();
        expect(within(funk).getByText('drums free')).toBeInTheDocument();
        expect(within(funk).getByText('full')).toBeInTheDocument();

        const priyas = within(tonight).getByRole('link', { name: "Priya's set, Friday jam" });
        expect(priyas).toHaveTextContent('on now · run by Priya');
        expect(within(priyas).getByText("You're on 1 song")).toBeInTheDocument();
        expect(within(priyas).getByText('bass and backing vocals')).toBeInTheDocument();
        expect(within(priyas).queryByText('Back to Black')).not.toBeInTheDocument();
    });

    it('lists coming up sets by date, and folds past ones to a few lines', async () => {
        const past = (id: number) =>
            mySet({ id, name: `Old set ${id}`, when: 'past', place: null, jam: { id: 9, name: 'Old jam', starts_on: '2026-11-14' }, played_count: 1 });
        await renderMySets(
            [
                mySet({ id: 5, name: 'Soul corner', when: 'coming_up', place: null, jam: { id: 6, name: 'January jam', starts_on: '2027-01-08' } }),
                past(7),
                past(8),
                past(9),
                past(10),
            ],
            4,
        );

        const comingUp = await screen.findByRole('list', { name: 'Coming up' });
        expect(within(comingUp).getByRole('link', { name: 'Soul corner, January jam' })).toHaveTextContent('January jam · Fri 8 Jan');
        expect(screen.queryByRole('list', { name: /Tonight/ })).not.toBeInTheDocument();

        const pastSets = screen.getByRole('list', { name: 'Past sets' });
        expect(within(pastSets).getAllByRole('link')).toHaveLength(3);
        expect(within(pastSets).getAllByRole('link')[0]).toHaveTextContent('1 of 2 played');

        await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
        expect(within(pastSets).getAllByRole('link')).toHaveLength(4);
    });

    it('says how to get going when you have no sets', async () => {
        await renderMySets([]);

        expect(await screen.findByText('No sets yet')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Go to jams →' })).toHaveAttribute('href', '/jams');
    });
});
