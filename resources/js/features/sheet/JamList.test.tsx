import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { renderWithProviders as renderBare } from '@/lib/test/render';

import { JamList } from './JamList';
import type { JamSheet, JamSummary } from './queries';
import { fakeApi, json } from './testServer';

/** Your songs on one set, for a card's drawer. */
function setOf(count: number): JamSummary['your_sets'] {
    return [
        {
            id: 9,
            name: 'Soul corner',
            run_by: 'Jo',
            place: 1,
            songs: Array.from({ length: count }, (_, index) => ({ id: index + 1, title: `Song ${index + 1}`, parts: ['Bass'] })),
        },
    ];
}

/** The app wraps every page in Undo; the card's going line needs it. */
const renderWithProviders = (ui: React.ReactElement, options?: Parameters<typeof renderBare>[1]) => renderBare(<UndoProvider>{ui}</UndoProvider>, options);

function jam(overrides: Partial<JamSummary>): JamSummary {
    return {
        id: 1,
        name: 'Friday jam',
        starts_on: '2027-01-09',
        start_time: null,
        day_word: 'tonight',
        end_time: null,
        venue_name: null,
        status: 'upcoming',
        is_taking_names: true,
        sets_count: 3,
        played_songs_count: 0,
        featured_sets: [],
        your_song_count: 0,
        your_played_song_count: 0,
        your_attendance: null,
        your_arriving_at: null,
        is_here: false,
        can_check_in: false,
        going: null,
        your_sets: [],
        found_by: null,
        ...overrides,
    };
}

describe('JamList', () => {
    it('folds your songs down in place under their sets, one card at a time', async () => {
        const yours = (id: number, title: string) => [{ id, name: 'Soul corner', run_by: 'Jo', place: 1, songs: [{ id, title, parts: ['Bass'] }] }];
        await renderWithProviders(
            <JamList
                jams={[
                    jam({ id: 1, your_song_count: 1, going: { count: 2, people: [] }, your_attendance: 'coming', your_sets: yours(1, 'Respect') }),
                    jam({
                        id: 2,
                        name: 'Spring jam',
                        starts_on: '2027-03-05',
                        your_song_count: 1,
                        going: { count: 0, people: [] },
                        your_sets: yours(2, 'Valerie'),
                    }),
                ]}
            />,
        );

        expect(screen.getByText('✓ Going')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Going' })).toBeInTheDocument();
        const [first, second] = screen.getAllByRole('button', { name: 'You’re on 1 song' });
        await userEvent.click(first!);
        expect(screen.getByText('Respect')).toBeInTheDocument();
        await userEvent.click(second!);
        expect(screen.getByText('Valerie')).toBeInTheDocument();
        expect(screen.queryByText('Respect')).not.toBeInTheDocument();
    });

    it('groups jams into on now, coming up and finished', async () => {
        await renderWithProviders(
            <JamList
                jams={[
                    jam({ id: 1, name: 'Thursday jam', status: 'in_session', your_song_count: 2, your_sets: setOf(2) }),
                    jam({
                        id: 2,
                        name: 'Friday jam',
                        your_song_count: 4,
                        your_attendance: 'coming',
                        going: { count: 3, people: [] },
                        your_sets: setOf(4),
                    }),
                    jam({
                        id: 3,
                        name: 'Christmas special',
                        status: 'finished',
                        starts_on: '2026-12-05',
                        your_song_count: 5,
                        your_played_song_count: 3,
                        played_songs_count: 14,
                    }),
                ]}
            />,
        );

        const live = screen.getByRole('region', { name: 'On now' });
        expect(within(live).getByRole('link', { name: /Thursday jam/ })).toHaveAttribute('href', '/jams/1');
        expect(within(live).getByRole('article', { name: 'Thursday jam' })).toHaveTextContent('On now');
        expect(within(live).getByRole('button', { name: 'You’re on 2 songs' })).toHaveAttribute('aria-expanded', 'false');

        const upcoming = screen.getByRole('region', { name: 'Coming up' });
        // Going has its own line now, as on Home (agreed 2026-12-24).
        expect(within(upcoming).getByRole('button', { name: 'You’re on 4 songs' })).toBeInTheDocument();
        expect(within(upcoming).getByText('✓ Going')).toBeInTheDocument();
        expect(within(upcoming).queryByText(/parts? free/)).not.toBeInTheDocument();

        const finished = screen.getByRole('region', { name: 'Finished' });
        expect(within(finished).getByRole('link', { name: /Christmas special.*14 songs · you played 3/ })).toBeInTheDocument();
    });

    it('heads the jams coming up by month, and leaves the year off their dates', async () => {
        const year = new Date().getFullYear();
        await renderWithProviders(
            <JamList
                jams={[
                    jam({ id: 1, name: 'First jam', starts_on: `${year + 1}-01-08` }),
                    jam({ id: 2, name: 'Second jam', starts_on: `${year + 1}-01-22` }),
                    jam({ id: 3, name: 'Third jam', starts_on: `${year + 1}-02-12` }),
                ]}
            />,
        );

        const january = screen.getByRole('region', { name: `January ${year + 1}` });
        expect(
            within(january)
                .getAllByRole('article')
                .map((card) => card.getAttribute('aria-label')),
        ).toEqual(['First jam', 'Second jam']);
        expect(within(january).getByRole('article', { name: 'First jam' })).not.toHaveTextContent(String(year + 1));
        expect(screen.getByRole('region', { name: `February ${year + 1}` })).toBeInTheDocument();
    });

    it('names the featured sets on a coming jam', async () => {
        await renderWithProviders(<JamList jams={[jam({ featured_sets: ['Soul corner', 'Big band night'] })]} />);

        // On a line of their own, after the number of sets (agreed 2026-12-29).
        expect(screen.getByRole('article', { name: 'Friday jam' })).toHaveTextContent('Soul corner and Big band night');
        expect(screen.getByRole('article', { name: 'Friday jam' })).not.toHaveTextContent('featuring');
    });

    it('says "you were on" where nothing was marked played, and the year above earlier years', async () => {
        await renderWithProviders(
            <JamList
                jams={[
                    jam({ id: 4, name: 'Imported jam', status: 'finished', starts_on: '2025-11-02', your_song_count: 13 }),
                    jam({ id: 5, name: 'Not yours', status: 'finished', starts_on: '2025-10-05', played_songs_count: 9 }),
                ]}
            />,
        );

        expect(screen.getByRole('heading', { name: '2025' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Imported jam\s*Sun 2 Nov · you were on 13/ })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Not yours\s*Sun 5 Oct · 9 songs$/ })).toBeInTheDocument();
    });

    it('shows five finished jams, then all of them on request', async () => {
        const finished = Array.from({ length: 7 }, (_, index) =>
            jam({ id: index + 10, name: `Jam ${index + 1}`, status: 'finished', starts_on: '2026-11-01' }),
        );
        await renderWithProviders(<JamList jams={finished} />);

        expect(screen.getAllByRole('link')).toHaveLength(5);
        await userEvent.click(screen.getByRole('button', { name: '2 more' }));
        expect(screen.getAllByRole('link')).toHaveLength(7);
    });

    it('says when nothing is coming up', async () => {
        await renderWithProviders(<JamList jams={[]} />);

        expect(screen.getByText('No jams coming up yet.')).toBeInTheDocument();
    });
});

describe('JamList for admins', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const created: JamSheet = {
        id: 8,
        version: 1,
        name: 'Friday jam',
        starts_on: '2027-01-15',
        start_time: '20:00',
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: { id: 7, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false },
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        going: { count: 0, people: [] },
        abilities: {
            set_attendance: true,
            check_in: false,
            check_in_others: false,
            write_in_guest: false,
            update: true,
            delete: true,
            start_set: true,
            start_jam: false,
            finish_jam: false,
            reopen_jam: false,
            move_on: false,
            arrange: false,
            aim: false,
        },
        timings: null,
        tonight: null,
        sets: [],
    };

    it('shows "+ New jam" only to people who can add one', async () => {
        await renderWithProviders(<JamList jams={[jam({})]} />);

        expect(screen.queryByRole('button', { name: '+ New jam' })).not.toBeInTheDocument();
    });

    it('adds a jam in place once it has a date, with Undo', async () => {
        const calls = fakeApi((call) =>
            call.url.endsWith('/venues') ? json(200, { data: [] }) : call.method === 'POST' ? json(201, { data: created }) : json(200, { data: created }),
        );

        await renderWithProviders(
            <UndoProvider>
                <JamList jams={[]} canAddJam />
            </UndoProvider>,
        );

        await userEvent.click(screen.getByRole('button', { name: '+ New jam' }));
        const card = screen.getByRole('group', { name: 'New jam' });
        expect(within(card).getByText('Members hear about this jam once added.')).toBeInTheDocument();
        expect(within(card).getByRole('button', { name: 'Add jam' })).toBeDisabled();

        fireEvent.change(within(card).getByLabelText('Starts'), { target: { value: '20:00' } });
        fireEvent.change(within(card).getByLabelText('Date'), { target: { value: '2027-01-15' } });
        expect(calls.filter((call) => call.method === 'POST')).toEqual([]);

        await userEvent.click(within(card).getByRole('button', { name: 'Add jam' }));

        expect(await screen.findByText('Added Friday jam')).toBeInTheDocument();
        expect(calls.filter((call) => call.method === 'POST')).toEqual([
            {
                url: expect.stringContaining('/api/v1/jams'),
                method: 'POST',
                body: { starts_on: '2027-01-15', name: null, start_time: '20:00', end_time: '00:00', venue_id: null, description: null },
            },
        ]);
        expect(within(card).getByLabelText('Name')).toHaveAttribute('placeholder', 'Friday jam');
    });

    it('shows the start time and venue on a jam card', async () => {
        await renderWithProviders(<JamList jams={[jam({ start_time: '19:30', end_time: null, venue_name: 'The Crown', sets_count: 2 })]} />);

        const card = screen.getByRole('article', { name: 'Friday jam' });
        expect(within(card).getByText(/· 7:30pm$/)).toBeInTheDocument();
        expect(within(card).getByText('The Crown')).toBeInTheDocument();
        expect(card).toHaveTextContent('2 sets');
    });
});
