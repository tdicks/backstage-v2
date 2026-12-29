import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { PagePending } from './PagePending';

describe('PagePending', () => {
    it('keeps a place’s heading over its placeholders (agreed 2026-12-29)', async () => {
        await renderWithProviders(<PagePending />, { path: '/jams' });

        expect(screen.getByRole('heading', { level: 1, name: 'Jams' })).toBeInTheDocument();
        expect(screen.getByRole('status', { name: 'Opening this page' })).toBeInTheDocument();
    });

    it('shows only placeholders on a page inside a place, whose heading isn’t known yet', async () => {
        await renderWithProviders(<PagePending />, { path: '/jams/4' });

        expect(screen.queryByRole('heading')).not.toBeInTheDocument();
        expect(screen.getByRole('status', { name: 'Opening this page' })).toBeInTheDocument();
    });
});
