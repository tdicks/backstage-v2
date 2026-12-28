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
 * so Links and router hooks work. `around` wraps the router, for what the app keeps across pages
 * (the Undo toasts).
 */
export async function renderWithProviders(
    ui: ReactNode,
    {
        path = '/',
        queryClient = createTestQueryClient(),
        around = (children) => children,
    }: { path?: string; queryClient?: QueryClient; around?: (children: ReactNode) => ReactNode } = {},
): Promise<RenderResult> {
    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const paths = [
        '/',
        '/jams',
        '/jams/$jamId',
        '/jams/$jamId/going',
        '/sets',
        '/sets/$setId',
        '/sets/$setId/playing',
        '/parts',
        '/songbook',
        '/songbook/$songId',
        '/you',
        '/you/notifications',
        '/you/details',
        '/you/invite',
        '/you/about',
        '/you/people',
        '/people/$personId',
        '/login',
        '/join',
        '/forgot-password',
        '/reset-password',
        '/confirm-email',
    ];
    const routes = paths.map((routePath) => createRoute({ getParentRoute: () => rootRoute, path: routePath, component: () => <>{ui}</> }));
    const router = createRouter({
        routeTree: rootRoute.addChildren(routes),
        history: createMemoryHistory({ initialEntries: [path] }),
    });

    await router.load();

    return render(<QueryClientProvider client={queryClient}>{around(<RouterProvider router={router as never} />)}</QueryClientProvider>);
}
