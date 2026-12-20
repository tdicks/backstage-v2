import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type MySet = components['schemas']['MySetResource'];

export const mySetsKeys = {
    all: () => ['my-sets'] as const,
};

/** Every set you run, help with or play in, and how many past ones there are. */
export function mySetsOptions() {
    return queryOptions({
        queryKey: mySetsKeys.all(),
        queryFn: async (): Promise<{ sets: MySet[]; pastCount: number }> => {
            const result = unwrap(await api.GET('/my-sets'));

            return { sets: result.data, pastCount: (result.meta?.past_count as number | undefined) ?? 0 };
        },
        staleTime: 30_000,
    });
}
