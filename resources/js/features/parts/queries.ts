import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type OpenParts = components['schemas']['OpenPartsResource'];
export type OpenSet = OpenParts['sets'][number];
export type OpenSong = OpenSet['songs'][number];
export type OpenSlot = OpenSong['open'][number];

/**
 * Parts you could play, by set (agreed 2026-12-28). Nothing moves while you're on the page: it's
 * fetched as you open it and not again until you next do (see the route's loader).
 */
export function openPartsQueryOptions() {
    return queryOptions({
        queryKey: ['open-parts'] as const,
        queryFn: async (): Promise<OpenParts> => unwrap(await api.GET('/open-parts')).data,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
}
