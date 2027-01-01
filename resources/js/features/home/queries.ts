import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { sheetKeys } from '@/features/sheet/queries';

export type Home = components['schemas']['HomeResource'];
export type NeedsYou = components['schemas']['NeedsYouResource'];

export const homeKeys = {
    home: () => ['home'] as const,
};

/** Home: what needs you, your next jam, gaps you could fill, and what changed. */
export function homeQueryOptions() {
    return queryOptions({
        queryKey: homeKeys.home(),
        queryFn: async (): Promise<Home> => unwrap(await api.GET('/home')).data,
        staleTime: 30_000,
    });
}

/** An answer from Home, or its Undo. */
export type HomeWrite =
    | { kind: 'let-have' | 'keep' | 'take-back' | 'ask-again-to-swap'; swapAskId: number; jamId: number | null }
    | { kind: 'in' | 'not-this-time'; slotAskId: number; jamId: number | null }
    | { kind: 'sign-up'; slotId: number; version: number; jamId: number | null; swap?: boolean }
    | { kind: 'interest' | 'not-interested'; slotId: number; jamId: number | null }
    | { kind: 'take-off'; slotId: number; version: number; jamId: number | null };

async function send(write: HomeWrite) {
    await ensureCsrfCookie();

    switch (write.kind) {
        case 'let-have':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/accept', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'keep':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/decline', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'take-back':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/take-back', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'ask-again-to-swap':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/restore', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'in':
            return unwrap(await api.POST('/slot-asks/{slotAsk}/accept', { params: { path: { slotAsk: write.slotAskId } } })).data;
        case 'not-this-time':
            return unwrap(await api.POST('/slot-asks/{slotAsk}/decline', { params: { path: { slotAsk: write.slotAskId } } })).data;
        case 'sign-up':
            return unwrap(await api.POST('/slots/{slot}/sign-up', { params: { path: { slot: write.slotId } }, body: write.swap ? { version: write.version, swap: true } : { version: write.version } }))
                .data;
        case 'interest':
            return unwrap(await api.POST('/slots/{slot}/interest', { params: { path: { slot: write.slotId } } })).data;
        case 'not-interested':
            return unwrap(await api.DELETE('/slots/{slot}/interest', { params: { path: { slot: write.slotId } } })).data;
        case 'take-off':
            return unwrap(await api.POST('/slots/{slot}/take-name-off', { params: { path: { slot: write.slotId } }, body: { version: write.version } })).data;
    }
}

/**
 * Answers and sign-ups from Home. Each returns the slot as it is now; Home and that jam's sheet
 * refresh afterwards, whatever happened.
 */
export function useHomeWrite() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['home', 'write'],
        mutationFn: send,
        onSettled: (_slot, _error, write) => {
            void queryClient.invalidateQueries({ queryKey: homeKeys.home() });

            if (write.jamId !== null) {
                void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(write.jamId) });
            }
        },
    });
}

/**
 * Leaving Home marks the notices it showed as seen, so next time they're under "Earlier" (agreed
 * 2026-12-29): on going to another page, or when the app is put away. `newestId` is the newest one
 * shown, so news that came in meanwhile stays new. Not a mutation, so it never holds back refreshes.
 */
export function useSeenOnLeavingHome(newestId: number | null) {
    const queryClient = useQueryClient();
    const unseen = useRef(newestId);
    unseen.current = newestId;

    useEffect(() => {
        let isOnHome = true;
        const markSeen = () => {
            const upTo = unseen.current;

            if (upTo === null) {
                return;
            }

            unseen.current = null;
            // Move them under Earlier now, so coming straight back to Home already shows them there
            // rather than waiting for the server; its answer then confirms it.
            queryClient.setQueryData<Home>(homeKeys.home(), (home) =>
                home === undefined
                    ? home
                    : {
                          ...home,
                          since: home.since.filter((notice) => notice.id > upTo),
                          earlier: [...home.since.filter((notice) => notice.id <= upTo), ...home.earlier],
                      },
            );
            void ensureCsrfCookie()
                .then(() => api.POST('/home/seen', { body: { up_to: upTo }, keepalive: true }))
                .catch(() => undefined)
                .finally(() => void queryClient.invalidateQueries({ queryKey: homeKeys.home() }));
        };
        const onHidden = () => {
            if (document.visibilityState === 'hidden') {
                markSeen();
            }
        };
        document.addEventListener('visibilitychange', onHidden);

        return () => {
            isOnHome = false;
            document.removeEventListener('visibilitychange', onHidden);
            // React runs effects twice while developing; only a real leave marks them seen.
            setTimeout(() => {
                if (!isOnHome) {
                    markSeen();
                }
            }, 0);
        };
    }, [queryClient]);
}

export type SearchResults = components['schemas']['SearchResource'];
export type SearchKind = SearchResults['order'][number];

/** Search everything (agreed 2026-12-26): songs, people, sets and jams, best group first. */
export function searchQueryOptions(typed: string) {
    return queryOptions({
        queryKey: ['search', typed] as const,
        queryFn: async (): Promise<SearchResults> => unwrap(await api.GET('/search', { params: { query: { search: typed } } })).data,
        staleTime: 30_000,
    });
}
