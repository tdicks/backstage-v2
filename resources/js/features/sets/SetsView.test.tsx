import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json } from '@/features/sheet/testServer';
import { renderWithProviders } from '@/lib/test/render';
import { SetsView } from './SetsView';
import type { ListedSet, SetsFilter } from './queries';

afterEach(() => {
    vi.unstubAllGlobals();
});

function mySet(overrides: Partial<ListedSet> = {}): ListedSet {
    return {
        id: 1,
        name: 'Funk hour',
        is_featured: false,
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

async function renderSets(sets: ListedSet[], { pastCount = 0, plannedCount = 0, filter = 'yours' as SetsFilter } = {}) {
    const calls = fakeApi(() => json(200, { data: sets, meta: { past_count: pastCount, planned_count: plannedCount } }));
    await renderSetsView(filter);

    return calls;
}

async function renderSetsView(filter: SetsFilter) {
    await renderWithProviders(
        <UndoProvider>
            <SetsView filter={filter} onFilterChange={() => {}} />
        </UndoProvider>,
        { path: '/sets' },
    );
}

/** A set's card around its name link. */
function cardOf(link: HTMLElement): HTMLElement {
    const card = link.closest('li');

    if (card === null) {
        throw new Error('No card around that link.');
    }

    return card;
}

describe('Sets', () => {
    it("shows tonight's sets with their place, what's free on yours and your parts on others'", async () => {
        await renderSets([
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
        expect(funk).toHaveAttribute('href', '/sets/1');
        const funkCard = cardOf(funk);
        expect(funkCard).toHaveTextContent('Friday jam');
        expect(funkCard).toHaveTextContent('Tonight · 3rd up');
        expect(funkCard).toHaveTextContent('Your set, with Sam');
        expect(within(funkCard).getByText('drums free')).toBeInTheDocument();
        expect(within(funkCard).getByText('full')).toBeInTheDocument();

        const priyas = cardOf(within(tonight).getByRole('link', { name: "Priya's set, Friday jam" }));
        expect(priyas).toHaveTextContent('On now');
        expect(priyas).toHaveTextContent('Priya’s set');
        expect(within(priyas).getByText("You're on 1 song")).toBeInTheDocument();
        expect(within(priyas).getByText('bass and backing vocals')).toBeInTheDocument();
        expect(within(priyas).queryByText('Back to Black')).not.toBeInTheDocument();
    });

    it('lists coming up sets by date, then your planned sets, which open on their own page', async () => {
        await renderSets(
            [
                mySet({ id: 5, name: 'Soul corner', when: 'coming_up', place: null, jam: { id: 6, name: 'January jam', starts_on: '2027-01-08' } }),
                mySet({
                    id: 8,
                    name: 'Funk ideas',
                    when: 'planned',
                    place: null,
                    jam: null,
                    song_count: 1,
                    songs: [{ id: 81, title: 'Respect', part_count: 4, free_parts: ['Vocals', 'Keys', 'Bass', 'Drums'], your_parts: [] }],
                }),
            ],
            { plannedCount: 1 },
        );

        // By month, then under the jam, so the card leaves the jam and the date out.
        const comingUp = await screen.findByRole('region', { name: 'Coming up' });
        expect(within(comingUp).getByRole('heading', { name: /^January( 2027)?$/ })).toBeInTheDocument();
        const onJam = within(comingUp).getByRole('list', { name: 'Fri 8 Jan · January jam' });
        expect(cardOf(within(onJam).getByRole('link', { name: 'Soul corner, January jam' }))).not.toHaveTextContent('January jam');
        expect(screen.queryByRole('list', { name: /Tonight/ })).not.toBeInTheDocument();

        const planned = within(screen.getByRole('list', { name: 'Planned · not on a jam yet' })).getByRole('link', { name: 'Funk ideas, planned' });
        expect(planned).toHaveAttribute('href', '/sets/8');
        expect(cardOf(planned)).toHaveTextContent('Not on a jam yet · 1 song');
        expect(within(cardOf(planned)).getByText('4 parts')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /^Planned, ?1$/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Plan a set' })).toBeInTheDocument();
    });

    it('lists past sets one to a line, with how many songs were played', async () => {
        const past = (id: number) =>
            mySet({
                id,
                name: `Old set ${id}`,
                when: 'past',
                role: 'none',
                run_by: 'Sam',
                place: null,
                jam: { id: 9, name: 'Old jam', starts_on: '2026-11-14' },
                played_count: 1,
            });
        const calls = await renderSets([past(7), past(8)], { pastCount: 60, filter: 'past' });

        const pastSets = await screen.findByRole('list', { name: 'Past sets' });
        expect(within(pastSets).getAllByRole('link')).toHaveLength(2);
        expect(within(pastSets).getAllByRole('link')[0]).toHaveTextContent('Old set 7 · SamSat 14 Nov · 1 of 2 played');
        expect(screen.getByText('The latest 2 of 60.')).toBeInTheDocument();
        expect(calls[0]?.url).toContain('filter=past');
    });

    it('searches as you type, with past sets that match underneath', async () => {
        const calls = fakeApi((call) =>
            json(200, {
                data: call.url.includes('filter=past')
                    ? [
                          mySet({
                              id: 3,
                              name: 'Amy night',
                              when: 'past',
                              role: 'none',
                              run_by: 'Priya',
                              place: null,
                              jam: { id: 9, name: 'Old jam', starts_on: '2026-11-14' },
                          }),
                      ]
                    : [mySet({ songs: [{ id: 12, title: 'Valerie', part_count: 3, free_parts: [], your_parts: [] }] })],
                meta: { past_count: 0, planned_count: 0 },
            }),
        );
        await renderSetsView('everyone');

        await userEvent.type(screen.getByRole('textbox', { name: 'Find a set' }), 'valerie');

        const found = await screen.findByRole('list', { name: 'Sets found' });
        expect(screen.getByText('1 set with “valerie”')).toBeInTheDocument();
        expect(within(found).getByRole('link')).toHaveTextContent('Funk hour · Valerie');
        expect(within(await screen.findByRole('list', { name: 'Past sets found' })).getByRole('link')).toHaveTextContent('Amy night · Priya');
        expect(calls.some((call) => call.url.includes('filter=everyone') && call.url.includes('search=valerie'))).toBe(true);
    });

    it('says how to get going when you have no sets', async () => {
        await renderSets([]);

        expect(await screen.findByText('No sets yet')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Plan a set' })).toBeInTheDocument();
    });

    it('plans a set only once Plan set is pressed, with the name written', async () => {
        const calls = fakeApi((call) =>
            call.method === 'POST'
                ? json(201, { data: { id: 9, name: 'Soul corner' } })
                : json(200, { data: [], meta: { past_count: 0, planned_count: 0 } }),
        );
        await renderSetsView('planned');

        await userEvent.click(await screen.findByRole('button', { name: '+ Plan a set' }));
        expect(screen.getByText('Only the people on this set see this until scheduled')).toBeInTheDocument();
        expect(calls.filter((call) => call.method === 'POST')).toEqual([]);

        await userEvent.type(screen.getByRole('textbox', { name: 'Set name' }), 'Soul corner');
        await userEvent.click(screen.getByRole('button', { name: 'Plan set' }));

        await waitFor(() => expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'Soul corner' }));
    });
});
