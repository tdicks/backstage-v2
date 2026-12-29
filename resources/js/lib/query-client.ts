import { QueryClient, replaceEqualDeep } from '@tanstack/react-query';
import { ApiError } from './api/client';

export function createQueryClient(): QueryClient {
    let ownChanges = 0;
    let isHoldingBack = false;

    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 30_000,
                retry: (failureCount, error) => {
                    if (error instanceof ApiError && error.status < 500) {
                        return false;
                    }

                    return failureCount < 2;
                },
                // While a change of yours is still saving, a refresh that comes back is kept back:
                // the server may not have the change yet, and showing its copy would flip the
                // change back on screen (agreed 2026-12-29). Your own changes always show.
                structuralSharing: (before: unknown, fetched: unknown) => {
                    if (before !== undefined && ownChanges === 0 && queryClient.isMutating() > 0) {
                        isHoldingBack = true;

                        return before;
                    }

                    return replaceEqualDeep(before, fetched);
                },
            },
        },
    });

    // The app's own writes into the cache (optimistic changes, the server's answer, putting
    // something back) go through setQueryData, so they're never kept back.
    const setQueryData = queryClient.setQueryData.bind(queryClient);
    queryClient.setQueryData = ((...args: Parameters<typeof setQueryData>) => {
        ownChanges++;

        try {
            return setQueryData(...args);
        } finally {
            ownChanges--;
        }
    }) as typeof queryClient.setQueryData;

    // Once nothing is waiting to save, fetch again whatever was kept back.
    queryClient.getMutationCache().subscribe(() => {
        if (isHoldingBack && queryClient.isMutating() === 0) {
            isHoldingBack = false;
            void queryClient.invalidateQueries();
        }
    });

    return queryClient;
}
