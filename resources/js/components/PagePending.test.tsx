import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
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

    it('keeps the Backstage loading screen until the app’s first page is ready (agreed 2026-12-29)', async () => {
        const rootRoute = createRootRoute();
        const home = createRoute({ getParentRoute: () => rootRoute, path: '/', loader: () => new Promise(() => undefined), component: () => <p>Home</p> });
        const router = createRouter({
            routeTree: rootRoute.addChildren([home]),
            history: createMemoryHistory({ initialEntries: ['/'] }),
            defaultPendingComponent: PagePending,
            defaultPendingMs: 0,
        });

        render(
            <QueryClientProvider client={createTestQueryClient()}>
                <RouterProvider router={router} />
            </QueryClientProvider>,
        );

        expect(await screen.findByText('Loading…')).toBeInTheDocument();
        expect(screen.getByText('Backstage')).toBeInTheDocument();
        expect(screen.queryByRole('status', { name: 'Opening this page' })).not.toBeInTheDocument();
    });
});
