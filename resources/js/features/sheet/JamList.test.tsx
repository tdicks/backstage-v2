import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { JamList } from './JamList';
import type { JamSummary } from './queries';

function jam(overrides: Partial<JamSummary>): JamSummary {
    return {
        id: 1,
        name: 'Friday jam',
        starts_on: '2027-01-09',
        status: 'upcoming',
        is_taking_names: true,
        sets_count: 3,
        your_song_count: 0,
        your_attendance: null,
        ...overrides,
    };
}

describe('JamList', () => {
    it('groups jams into on now, coming up and finished', async () => {
        await renderWithProviders(
            <JamList
                jams={[
                    jam({ id: 1, name: 'Thursday jam', status: 'in_session', your_song_count: 2 }),
                    jam({ id: 2, name: 'Friday jam', your_song_count: 4, your_attendance: 'coming' }),
                    jam({ id: 3, name: 'Christmas special', status: 'finished', starts_on: '2026-12-05', your_song_count: 5 }),
                ]}
            />,
        );

        const live = screen.getByRole('region', { name: 'On now' });
        expect(within(live).getByRole('link', { name: /Thursday jam/ })).toHaveAttribute('href', '/jams/1');
        expect(within(live).getByText('In session')).toBeInTheDocument();

        const upcoming = screen.getByRole('region', { name: 'Coming up' });
        expect(within(upcoming).getByText("You're on 4 songs · Coming")).toBeInTheDocument();

        const finished = screen.getByRole('region', { name: 'Finished' });
        expect(within(finished).getByText(/you played 5/)).toBeInTheDocument();
    });

    it('shows five finished jams, then all of them on request', async () => {
        const finished = Array.from({ length: 7 }, (_, index) =>
            jam({ id: index + 10, name: `Jam ${index + 1}`, status: 'finished', starts_on: '2026-11-01' }),
        );
        await renderWithProviders(<JamList jams={finished} />);

        expect(screen.getAllByRole('link')).toHaveLength(5);
        await userEvent.click(screen.getByRole('button', { name: 'Show all 7' }));
        expect(screen.getAllByRole('link')).toHaveLength(7);
    });

    it('says when nothing is coming up', async () => {
        await renderWithProviders(<JamList jams={[]} />);

        expect(screen.getByText('No jams coming up yet.')).toBeInTheDocument();
    });
});
