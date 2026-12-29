import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PagePending, PAGE_PENDING_MS } from './components/PagePending';
import { keepAppCode } from './lib/offline/keepCode';
import { PageTrouble } from './components/PageTrouble';
import { watchForNewVersion } from './lib/newVersion';
import { fetchEveryPageCode } from './lib/offline/pageCode';
import { pageTransitionTypes } from './lib/motion';
import { createQueryClient } from './lib/query-client';
import { routeTree } from './routeTree.gen';

watchForNewVersion();

const queryClient = createQueryClient();

const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultViewTransition: { types: pageTransitionTypes },
    // A page that can't open says so, never a blank page (agreed 2026-12-29).
    defaultErrorComponent: PageTrouble,
    // A tap is answered at once: a page whose data is slow shows with placeholders (agreed 2026-12-29).
    defaultPendingComponent: PagePending,
    defaultPendingMs: PAGE_PENDING_MS,
});

fetchEveryPageCode(router);
keepAppCode();

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}

const root = document.getElementById('app');

if (root) {
    createRoot(root).render(
        <StrictMode>
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>
        </StrictMode>,
    );
}
