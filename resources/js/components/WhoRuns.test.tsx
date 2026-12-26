import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { WhoRuns } from './WhoRuns';

const priya = { id: 2, name: 'Priya Shah', personId: 2 };
const helpers = [
    { id: 3, name: 'Jo Mensah', personId: 3 },
    { id: 1, name: 'you', isYou: true, personId: 1 },
    { id: 9, name: 'Former member' },
];

describe('WhoRuns', () => {
    it('links names to their cards where asked, but never you or former members (agreed 2026-12-26)', async () => {
        await renderWithProviders(<WhoRuns owner={priya} collaborators={helpers} linkFrom="Friday jam" />);

        expect(screen.getByRole('link', { name: 'Priya Shah' })).toHaveAttribute('href', '/people/2');
        expect(screen.getByRole('link', { name: 'Jo Mensah' })).toHaveAttribute('href', '/people/3');
        expect(screen.getByRole('link', { name: 'Priya Shah' })).toHaveClass('decoration-link', 'decoration-dotted', 'text-ink');
        expect(screen.queryByRole('link', { name: 'you' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Former member' })).not.toBeInTheDocument();
    });

    it('keeps names plain without somewhere to come back to, as on a folded card', async () => {
        await renderWithProviders(<WhoRuns owner={priya} collaborators={helpers} />);

        expect(screen.queryAllByRole('link')).toHaveLength(0);
        expect(screen.getByText('Priya Shah')).toBeInTheDocument();
    });
});
