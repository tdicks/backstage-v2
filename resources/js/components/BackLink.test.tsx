import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, useRouterState } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { BackLink, cameFrom } from './BackLink';

/** Sets with a link to a jam, and the jam with its back link. */
function Places() {
    const pathname = useRouterState({ select: (state) => state.location.pathname });

    return pathname === '/sets' ? (
        <Link to="/jams/$jamId" params={{ jamId: 1 }} state={cameFrom('Sets')}>
            Friday jam
        </Link>
    ) : (
        <BackLink to="/jams" label="Jams" />
    );
}

describe('BackLink', () => {
    it('names the place a page was opened from and goes back to it', async () => {
        await renderWithProviders(<Places />, { path: '/sets' });

        await userEvent.click(screen.getByRole('link', { name: 'Friday jam' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Sets' }));

        expect(await screen.findByRole('link', { name: 'Friday jam' })).toBeInTheDocument();
    });

    it("opens the page's natural home when the page was opened directly", async () => {
        await renderWithProviders(<Places />, { path: '/jams/1' });

        expect(screen.getByRole('link', { name: 'Jams' })).toHaveAttribute('href', '/jams');
    });
});
