import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { JamCalendar } from './JamCalendar';
import type { JamSummary } from './queries';

const jam = (overrides: Partial<JamSummary>) =>
    ({ id: 1, name: 'Friday jam', starts_on: '2027-01-01', status: 'upcoming', is_taking_names: true, your_attendance: null, ...overrides }) as JamSummary;

describe('JamCalendar', () => {
    const jams = [
        jam({ id: 1, name: 'Friday jam', starts_on: '2027-01-01', your_attendance: 'coming' }),
        jam({ id: 2, name: 'Blues night', starts_on: '2027-01-15' }),
        jam({ id: 3, name: 'Soul night', starts_on: '2027-02-05', is_taking_names: false }),
        jam({ id: 4, name: 'Old times', starts_on: '2026-12-10', status: 'finished' }),
    ];

    it('opens on the next jam’s month, weeks from Monday, with its jam days to pick and yours marked', async () => {
        const onPick = vi.fn();
        render(<JamCalendar jams={jams} onPick={onPick} today={new Date(2026, 11, 30)} />);
        const calendar = screen.getByRole('region', { name: 'Calendar' });

        expect(within(calendar).getByText('January 2027')).toBeInTheDocument();
        expect(
            within(calendar)
                .getAllByRole('columnheader')
                .map((day) => day.textContent),
        ).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
        // 1 January 2027 is a Friday: four blank days before it.
        expect(within(calendar).getAllByRole('row')[1]?.querySelectorAll('td:empty')).toHaveLength(4);
        expect(
            within(calendar)
                .getAllByRole('button', { name: /, (Fri|Sat|Sun|Mon|Tue|Wed|Thu) / })
                .map((day) => day.getAttribute('aria-label')),
        ).toEqual(['Friday jam, Fri 1 Jan, you’re going', 'Blues night, Fri 15 Jan']);
        expect(
            within(screen.getByRole('list', { name: 'Key' }))
                .getAllByRole('listitem')
                .map((item) => item.textContent),
        ).toEqual(['A jam', 'You’re going', 'Sign-ups open']);

        await userEvent.click(screen.getByRole('button', { name: 'Blues night, Fri 15 Jan' }));
        expect(onPick).toHaveBeenCalledWith(jams[1]);
    });

    it('moves a month with the arrows, to finished jams too, and outlines today', async () => {
        render(<JamCalendar jams={jams} onPick={() => undefined} today={new Date(2026, 11, 30)} />);

        await userEvent.click(screen.getByRole('button', { name: 'Later month' }));
        expect(screen.getByText('February 2027')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Soul night, Fri 5 Feb' })).toBeInTheDocument();
        expect(within(screen.getByRole('list', { name: 'Key' })).getByText('Sign-ups closed')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Earlier month' }));
        await userEvent.click(screen.getByRole('button', { name: 'Earlier month' }));
        expect(screen.getByText('December 2026')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Old times, Thu 10 Dec' })).toBeInTheDocument();
        expect(screen.getByText('30')).toHaveAttribute('aria-current', 'date');
    });
});
