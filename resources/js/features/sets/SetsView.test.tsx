import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { fakeApi, json } from '@/features/sheet/testServer';
import { renderWithProviders } from '@/lib/test/render';
import { SetsView } from './SetsView';
import type { ListedSet, SetsFilter, SetsOrder } from './queries';
import { useState } from 'react';

// The fixtures' dates are in December 2026: past that, dates outside this year gain their year.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T12:00:00'));
});
afterEach(() => vi.useRealTimers());

afterEach(() => {
    vi.unstubAllGlobals();
});

function mySet(overrides: Partial<ListedSet> = {}): ListedSet {
    return {
        id: 1,
        name: 'Funk hour',
        description: null,
        is_featured: false,
        is_taking_names: true,
        when: 'tonight',
        is_looking_for_performers: false,
        created_at: '2026-12-01T10:00:00+00:00',
        role: 'runs',
        jam: { id: 4, name: 'Friday jam', starts_on: '2026-12-20', day_word: 'tonight' },
        place: { state: 'to_come', place: 3 },
        run_by: null,
        helpers: [],
        song_count: 2,
        played_count: 0,
        songs: [
            { id: 11, title: 'Superstition', artist: 'The Band', part_count: 3, free_parts: ['Drums'], your_parts: ['Keys'], notes: [] },
            { id: 12, title: 'Valerie', artist: 'The Band', part_count: 3, free_parts: [], your_parts: [], notes: [] },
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
                    { id: 21, title: 'Rehab', artist: 'The Band', part_count: 4, free_parts: ['Drums'], your_parts: ['Bass', 'Backing vocals'], notes: [] },
                    { id: 22, title: 'Back to Black', artist: 'The Band', part_count: 4, free_parts: [], your_parts: [], notes: [] },
                ],
            }),
        ]);

        const tonight = await screen.findByRole('list', { name: 'Tonight · Friday jam' });
        const funk = within(tonight).getByRole('link', { name: 'Funk hour, Friday jam' });
        expect(funk).toHaveAttribute('href', '/sets/1');
        // The jam's folded card, with › to open the set's page (agreed 2026-12-24).
        const funkCard = cardOf(funk);
        expect(funkCard).toHaveTextContent('3rd up');
        expect(funkCard).toHaveTextContent('Your set, with Sam');
        expect(funkCard).toHaveTextContent('2 songs');
        expect(funkCard).not.toHaveTextContent('Superstition');

        const priyas = cardOf(within(tonight).getByRole('link', { name: "Priya's set, Friday jam" }));
        expect(priyas).toHaveTextContent('On now');
        expect(priyas).toHaveTextContent('Priya’s set');
        expect(priyas).toHaveTextContent('You’re on 1 song');
        expect(priyas).not.toHaveTextContent('Rehab');
    });

    it('lists coming up sets by date, then your planned sets, which open on their own page', async () => {
        await renderSets(
            [
                mySet({
                    id: 5,
                    name: 'Soul corner',
                    when: 'coming_up',
                    place: null,
                    jam: { id: 6, name: 'January jam', starts_on: '2027-01-08', day_word: 'tonight' },
                }),
                mySet({
                    id: 8,
                    name: 'Funk ideas',
                    when: 'planned',
                    place: null,
                    jam: null,
                    song_count: 1,
                    songs: [
                        {
                            id: 81,
                            title: 'Respect',
                            artist: 'The Band',
                            part_count: 4,
                            free_parts: ['Vocals', 'Keys', 'Bass', 'Drums'],
                            your_parts: [],
                            notes: [],
                        },
                    ],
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

        const planned = within(screen.getByRole('list', { name: 'Planned' })).getByRole('link', { name: 'Funk ideas, planned' });
        expect(planned).toHaveAttribute('href', '/sets/8');
        expect(cardOf(planned)).not.toHaveTextContent('Not scheduled yet');
        expect(cardOf(planned)).toHaveTextContent('1 song');
        expect(screen.getByRole('tab', { name: /^Planned, ?1$/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Plan a set' })).toBeInTheDocument();
    });

    it("puts sets in sections that fold in place, remembering what was folded, with your own looking set beside everyone else's (agreed 2026-12-26)", async () => {
        window.localStorage.clear();
        const sets = [
            mySet({
                id: 5,
                name: 'Soul corner',
                when: 'coming_up',
                place: null,
                jam: { id: 6, name: 'January jam', starts_on: '2027-01-08', day_word: 'tonight' },
            }),
            mySet({ id: 7, name: 'Alter Bridge', when: 'looking', role: 'none', run_by: 'Sofie', place: null, jam: null, is_looking_for_performers: true }),
            mySet({ id: 9, name: 'Mine, looking', when: 'planned', place: null, jam: null, is_looking_for_performers: true }),
            mySet({ id: 8, name: 'Funk ideas', when: 'planned', place: null, jam: null }),
        ];
        await renderSets(sets, { filter: 'everyone' });

        const scheduled = await screen.findByRole('region', { name: 'Scheduled' });
        expect(within(scheduled).getByRole('heading', { level: 2 })).toHaveTextContent('Scheduled1 set');
        const looking = screen.getByRole('region', { name: 'Looking for performers' });
        expect(
            within(looking)
                .getAllByRole('link')
                .map((link) => link.getAttribute('aria-label')),
        ).toEqual(['Alter Bridge, planned', 'Mine, looking, planned']);
        expect(within(screen.getByRole('region', { name: 'Planned' })).getByRole('link', { name: 'Funk ideas, planned' })).toBeInTheDocument();
        // The section says it's looking, so the card says what's open instead.
        expect(cardOf(within(looking).getByRole('link', { name: 'Alter Bridge, planned' }))).toHaveTextContent('1 open part');
        expect(cardOf(within(looking).getByRole('link', { name: 'Alter Bridge, planned' }))).not.toHaveTextContent('Looking for performers');

        await userEvent.click(within(scheduled).getByRole('button', { name: /^Scheduled/ }));
        expect(within(scheduled).getByRole('button', { name: /^Scheduled/ })).toHaveAttribute('aria-expanded', 'false');
        expect(within(scheduled).queryByRole('link')).not.toBeInTheDocument();
        expect(scheduled).toHaveTextContent('Fri 8 Jan: Soul corner');
        expect(JSON.parse(window.localStorage.getItem('backstage.sets.folded') ?? '{}')).toHaveProperty('scheduled');
        window.localStorage.clear();
    });

    it('has nothing to fold when there is only one section', async () => {
        window.localStorage.setItem('backstage.sets.folded', JSON.stringify({ planned: '2026-01-01' }));
        await renderSets([mySet({ id: 8, name: 'Funk ideas', when: 'planned', place: null, jam: null })], { filter: 'planned', plannedCount: 1 });

        const planned = await screen.findByRole('region', { name: 'Planned' });
        expect(within(planned).queryByRole('button', { name: /^Planned/ })).not.toBeInTheDocument();
        expect(within(planned).getByRole('link', { name: 'Funk ideas, planned' })).toBeInTheDocument();
        window.localStorage.clear();
    });

    it('sorts inside each section like the songbook, and lists scheduled sets with their jam when not by jam (agreed 2026-12-26)', async () => {
        const sets = [
            mySet({ id: 1, name: 'Funk hour', when: 'tonight', created_at: '2026-12-01T10:00:00+00:00' }),
            mySet({
                id: 5,
                name: 'Soul corner',
                when: 'coming_up',
                place: null,
                jam: { id: 6, name: 'Jazz night', starts_on: '2027-01-15', day_word: 'tonight' },
                created_at: '2026-12-20T10:00:00+00:00',
            }),
        ];
        fakeApi(() => json(200, { data: sets, meta: { past_count: 0, planned_count: 0, others_count: 0 } }));
        function Sorted() {
            const [order, setOrder] = useState<SetsOrder>('jam');

            return <SetsView filter="everyone" onFilterChange={() => {}} order={order} onOrderChange={setOrder} />;
        }
        await renderWithProviders(
            <UndoProvider>
                <Sorted />
            </UndoProvider>,
            { path: '/sets' },
        );

        expect(await screen.findAllByText('2 sets')).toHaveLength(2);
        await userEvent.click(screen.getByRole('button', { name: 'Order: By jam' }));
        expect(
            within(screen.getByRole('group', { name: 'Order' }))
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['By jam', 'Newest', 'A–Z', 'Open parts']);
        await userEvent.click(screen.getByRole('button', { name: 'Newest' }));
        expect(screen.getByRole('button', { name: 'Order: Newest' })).toBeInTheDocument();
        const list = await screen.findByRole('list', { name: 'Scheduled sets' });
        const cards = within(list).getAllByRole('listitem');
        expect(cards.map((card) => within(card).getAllByRole('link')[0]?.getAttribute('aria-label'))).toEqual([
            'Soul corner, Jazz night',
            'Funk hour, Friday jam',
        ]);
        expect(cards[1]).toHaveTextContent('Tonight');
        expect(screen.queryByRole('heading', { name: /^January/ })).not.toBeInTheDocument();
    });

    it("says under Yours what's hidden, and Everyone's is one tap away", async () => {
        fakeApi(() => json(200, { data: [mySet()], meta: { past_count: 0, planned_count: 0, others_count: 3 } }));
        const onFilterChange = vi.fn();
        await renderWithProviders(
            <UndoProvider>
                <SetsView filter="yours" onFilterChange={onFilterChange} />
            </UndoProvider>,
            { path: '/sets' },
        );

        expect(await screen.findByText(/Showing your sets\. 3 more by others\./)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: "See everyone's" }));
        expect(onFilterChange).toHaveBeenCalledWith('everyone');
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
                jam: { id: 9, name: 'Old jam', starts_on: '2026-11-14', day_word: 'tonight' },
                played_count: 1,
            });
        const calls = await renderSets([past(7), past(8)], { pastCount: 60, filter: 'past' });

        const pastSets = await screen.findByRole('list', { name: 'Past sets' });
        expect(within(pastSets).getAllByRole('link')).toHaveLength(2);
        expect(within(pastSets).getAllByRole('link')[0]).toHaveTextContent('Old set 7 · SamSat 14 Nov · 1 of 2 played');
        expect(screen.getByText('The latest 2 of 60.')).toBeInTheDocument();
        expect(calls[0]?.url).toContain('filter=past');
    });

    it('searches as you type: sets by name, then songs with their set and jam, past ones last', async () => {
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
                              jam: { id: 9, name: 'Old jam', starts_on: '2026-11-14', day_word: 'tonight' },
                              songs: [{ id: 30, title: 'Valerie', artist: 'Amy Winehouse', part_count: 3, free_parts: [], your_parts: [], notes: [] }],
                          }),
                      ]
                    : [
                          mySet({
                              songs: [
                                  { id: 12, title: 'Valerie', artist: 'The Zutons', part_count: 3, free_parts: ['Drums'], your_parts: [], notes: [] },
                                  { id: 13, title: 'Respect', artist: 'Aretha Franklin', part_count: 3, free_parts: [], your_parts: [], notes: [] },
                              ],
                          }),
                          mySet({ id: 4, name: 'Valerie’s set', role: 'none', run_by: 'Jo', songs: [] }),
                      ],
                meta: { past_count: 0, planned_count: 0 },
            }),
        );
        await renderSetsView('everyone');

        await userEvent.type(screen.getByRole('textbox', { name: 'Find a set' }), 'valerie');

        // Agreed 2026-12-24: a section for sets, then one for songs.
        const sets = await screen.findByRole('list', { name: 'Sets found' });
        expect(
            within(sets)
                .getAllByRole('link')
                .map((link) => link.getAttribute('aria-label')),
        ).toEqual(['Valerie’s set']);
        expect(within(sets).getByRole('link')).toHaveTextContent('Jo’s set');

        const songs = await screen.findByRole('list', { name: 'Songs found' });
        // Both songs, not just the first to arrive (this was flaky in CI, 2026-12-26).
        await waitFor(() => expect(within(songs).getAllByRole('link')).toHaveLength(2));
        const [funk, amy] = within(songs).getAllByRole('link');
        expect(funk).toHaveAccessibleName('Valerie on Funk hour');
        expect(funk).toHaveTextContent('Valerie · The Zutons');
        expect(funk).toHaveTextContent('On Funk hour');
        expect(funk).toHaveTextContent('1 open part');
        expect(amy).toHaveAccessibleName('Valerie on Amy night');
        expect(amy).toHaveTextContent('On Amy night · Old jam');
        expect(within(songs).queryByText(/Respect/)).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: '“valerie” in the Songbook' })).toHaveAttribute('href', '/songbook?q=valerie');
        expect(calls.some((call) => call.url.includes('filter=everyone') && call.url.includes('search=valerie'))).toBe(true);
    });

    it('says when nothing matches, and offers the Songbook', async () => {
        fakeApi(() => json(200, { data: [], meta: { past_count: 0, planned_count: 0 } }));
        await renderSetsView('everyone');

        await userEvent.type(screen.getByRole('textbox', { name: 'Find a set' }), 'zappa');

        expect(await screen.findByText('No sets or songs with “zappa”.')).toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'Sets found' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: '“zappa” in the Songbook' })).toBeInTheDocument();
    });

    it('says how to get going when you have no sets', async () => {
        await renderSets([]);

        expect(await screen.findByText('No sets yet')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Plan a set' })).toBeInTheDocument();
    });

    it('plans a set only once Plan set is pressed, with the name written', async () => {
        const calls = fakeApi((call) =>
            call.method === 'POST' ? json(201, { data: { id: 9, name: 'Soul corner' } }) : json(200, { data: [], meta: { past_count: 0, planned_count: 0 } }),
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
