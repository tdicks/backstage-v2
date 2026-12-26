import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { sheetKeys } from '@/features/sheet/queries';

export type Home = components['schemas']['HomeResource'];
export type NeedsYou = components['schemas']['NeedsYouResource'];
export type Gap = components['schemas']['GapResource'];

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
    | { kind: 'sign-up'; slotId: number; version: number; jamId: number | null }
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
            return unwrap(await api.POST('/slots/{slot}/sign-up', { params: { path: { slot: write.slotId } }, body: { version: write.version } })).data;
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

/** "Clear": everything under "Since you last looked" has been seen. */
export function useClearSince() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['home', 'seen'],
        mutationFn: async () => {
            await ensureCsrfCookie();
            const { error, response } = await api.POST('/home/seen');

            if (error !== undefined || !response.ok) {
                throw new Error("Couldn't clear that.");
            }
        },
        onMutate: () => {
            queryClient.setQueryData<Home>(homeKeys.home(), (home) => (home ? { ...home, since: [] } : home));
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: homeKeys.home() }),
    });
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
