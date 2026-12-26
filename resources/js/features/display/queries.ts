import { queryOptions } from '@tanstack/react-query';
import { api, ApiError, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Screen = components['schemas']['DisplayScreenResource'];
export type ScreenJam = NonNullable<Screen['jam']>;

/** How often a display checks for changes: it has nothing to tap, so it never needs a refresh. */
export const SCREEN_REFRESH_MS = 10_000;

/** What a display shows now. A reset address answers 404, and stays that way. */
export function screenQueryOptions(code: string) {
    return queryOptions({
        queryKey: ['screen', code] as const,
        queryFn: async (): Promise<Screen> => unwrap(await api.GET('/screens/{code}', { params: { path: { code } } })).data,
        refetchInterval: (query) => (query.state.error instanceof ApiError && query.state.error.status === 404 ? false : SCREEN_REFRESH_MS),
        refetchIntervalInBackground: true,
        retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 3,
    });
}
