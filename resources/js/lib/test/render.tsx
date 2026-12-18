import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';

export function createTestQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
}

/**
 * Renders a component inside a query client and a minimal router at the given path,
 * so Links and router hooks work.
 */
export async function renderWithProviders(ui: ReactNode, { path = '/' }: { path?: string } = {}): Promise<RenderResult> {
    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const paths = ['/', '/sheets', '/my-sets', '/songbook', '/you', '/login'];
    const routes = paths.map((routePath) =>
        createRoute({ getParentRoute: () => rootRoute, path: routePath, component: () => <>{ui}</> }),
    );
    const router = createRouter({
        routeTree: rootRoute.addChildren(routes),
        history: createMemoryHistory({ initialEntries: [path] }),
    });

    await router.load();

    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <RouterProvider router={router as never} />
        </QueryClientProvider>,
    );
}
