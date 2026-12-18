import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { PlaceNav } from './PlaceNav';

describe('PlaceNav', () => {
    it('shows the five places and nothing else', async () => {
        await renderWithProviders(<PlaceNav />);

        const links = await screen.findAllByRole('link');
        expect(links.map((link) => link.textContent)).toEqual(['Home', 'Sheets', 'My sets', 'Songbook', 'You']);
    });

    it('marks the current place', async () => {
        await renderWithProviders(<PlaceNav />, { path: '/songbook' });

        expect(await screen.findByRole('link', { name: 'Songbook' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    });
});
