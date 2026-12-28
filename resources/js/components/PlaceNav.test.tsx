import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { PlaceNav } from './PlaceNav';

describe('PlaceNav', () => {
    it('shows the five places and nothing else', async () => {
        await renderWithProviders(<PlaceNav />);

        const links = await screen.findAllByRole('link');
        expect(links.map((link) => link.textContent)).toEqual(['Home', 'Jams', 'Sets', 'Songbook', 'You']);
    });

    it('marks the current place', async () => {
        await renderWithProviders(<PlaceNav />, { path: '/songbook' });

        expect(await screen.findByRole('link', { name: 'Songbook' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    });

    it('keeps Home current on its subpages (agreed 2026-12-28)', async () => {
        await renderWithProviders(<PlaceNav />, { path: '/parts' });

        expect(await screen.findByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')).toHaveLength(1);
    });

    it('colours only the current place, so the highlight shows', async () => {
        await renderWithProviders(<PlaceNav />, { path: '/sets' });

        const current = await screen.findByRole('link', { name: 'Sets' });
        expect(current).toHaveClass('text-desk-action');
        expect(current).not.toHaveClass('text-desk-muted');
        expect(screen.getByRole('link', { name: 'Jams' })).toHaveClass('text-desk-muted');
    });
});
