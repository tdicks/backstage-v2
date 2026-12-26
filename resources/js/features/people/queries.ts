import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type PersonCard = components['schemas']['PersonCardResource'];
export type DirectoryPerson = components['schemas']['DirectoryPersonResource'];

export const peopleKeys = {
    all: () => ['people'] as const,
    everyone: () => ['people', 'everyone'] as const,
    card: (personId: number) => ['people', personId] as const,
};

/** People (You › People): everyone listed, A–Z. */
export function peopleQueryOptions() {
    return queryOptions({
        queryKey: peopleKeys.everyone(),
        queryFn: async (): Promise<DirectoryPerson[]> => unwrap(await api.GET('/people/everyone')).data,
        staleTime: 60_000,
    });
}

/** A person's card. */
export function personCardQueryOptions(personId: number) {
    return queryOptions({
        queryKey: peopleKeys.card(personId),
        queryFn: async (): Promise<PersonCard> => unwrap(await api.GET('/people/{person}', { params: { path: { person: personId } } })).data,
        staleTime: 30_000,
    });
}
