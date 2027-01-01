import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { messageOf, sheetKeys, type JamSheet, type SheetSet } from '@/features/sheet/queries';

export type ListedSet = components['schemas']['MySetResource'];
export type SetsFilter = 'yours' | 'planned' | 'everyone' | 'past';
/** How sets are sorted inside each section (agreed 2026-12-26). */
export type SetsOrder = 'jam' | 'newest' | 'az' | 'open';

export const setsKeys = { all: () => ['sets'] as const, list: (filter: SetsFilter, search: string) => ['sets', { filter, search }] as const };

/** The sets for one filter on the Sets page, and how many planned and past ones there are. */
export function setsOptions(filter: SetsFilter, search = '') {
    return queryOptions({
        queryKey: setsKeys.list(filter, search),
        queryFn: async (): Promise<{ sets: ListedSet[]; pastCount: number; plannedCount: number; othersCount: number }> => {
            const result = unwrap(await api.GET('/sets', { params: { query: { filter, ...(search === '' ? {} : { search }) } } }));
            const meta = (result.meta ?? {}) as { past_count?: number; planned_count?: number; others_count?: number };

            return { sets: result.data, pastCount: meta.past_count ?? 0, plannedCount: meta.planned_count ?? 0, othersCount: meta.others_count ?? 0 };
        },
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    });
}

/**
 * A planned set has no jam, but its page reuses the sheet's set and song lines, which keep a jam's
 * sheet in the cache by jam id. So a planned set lives under a stand-in sheet with a negative id,
 * and every write to it lands back on that page.
 */
export function plannedSheetId(setId: number): number {
    return -setId;
}

export function isPlannedSheet(jamId: number): boolean {
    return jamId < 0;
}

function standInSheet(set: SheetSet): JamSheet {
    return {
        id: plannedSheetId(set.id),
        version: 1,
        name: '',
        starts_on: '',
        start_time: null,
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: false,
        host: null,
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        abilities: {
            set_attendance: false,
            check_in: false,
            check_in_others: false,
            write_in_guest: false,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false,
            reopen_jam: false,
            move_on: false,
            arrange: false,
            plan: false,
            aim: false,
        },
        timings: null,
        tonight: null,
        plan: null,
        answers: null,
        door: null,
        going: { count: 0, people: [] },
        sets: [set],
    };
}

/** A planned set, as its own one-set sheet. */
export function plannedSetOptions(setId: number) {
    return queryOptions({
        queryKey: sheetKeys.jam(plannedSheetId(setId)),
        queryFn: async (): Promise<JamSheet> => standInSheet(unwrap(await api.GET('/sets/{set}', { params: { path: { set: setId } } })).data),
        retry: false,
    });
}

/** Plans a new set with no jam yet, with the name written or named after you. */
export function usePlanSet(onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['sets', 'plan'],
        mutationFn: async (name: string | null): Promise<SheetSet> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/sets', { body: { name } })).data;
        },
        onSuccess: (set) => queryClient.setQueryData(sheetKeys.jam(plannedSheetId(set.id)), standInSheet(set)),
        onError: (error) => onProblem(messageOf(error, "Couldn't plan a set.")),
        onSettled: () => void queryClient.invalidateQueries({ queryKey: setsKeys.all() }),
    });
}

/** Where a set goes: onto a jam (`toJamId`), or off one back to planned (`toJamId: null`). */
export type SetMove = { setId: number; fromJamId: number | null; toJamId: number | null };

/**
 * Puts a planned set on a jam, or takes it off its jam back to planned. Each is the other's Undo.
 * The set leaves the sheet it was on and turns up on the other.
 */
export function useMoveSet(onProblem: (message: string) => void) {
    const queryClient = useQueryClient();
    const sheetOf = (jamId: number | null, setId: number) => sheetKeys.jam(jamId ?? plannedSheetId(setId));

    return useMutation({
        mutationKey: ['sets', 'move'],
        mutationFn: async (move: SetMove): Promise<SheetSet> => {
            await ensureCsrfCookie();

            return move.toJamId === null
                ? unwrap(await api.DELETE('/sets/{set}/jam', { params: { path: { set: move.setId } } })).data
                : unwrap(await api.PUT('/sets/{set}/jam', { params: { path: { set: move.setId } }, body: { jam_id: move.toJamId } })).data;
        },
        onSuccess: (set, move) => {
            queryClient.setQueryData<JamSheet>(sheetOf(move.fromJamId, set.id), (sheet) =>
                sheet ? { ...sheet, sets: sheet.sets.filter((candidate) => candidate.id !== set.id) } : sheet,
            );

            // The set's page reads where the set is from here, so it follows the set either way.
            queryClient.setQueryData(sheetKeys.jam(plannedSheetId(set.id)), standInSheet(set));
        },
        onError: (error) => onProblem(messageOf(error, "Couldn't move that set.")),
        onSettled: (_set, _error, move) => {
            if (move.toJamId !== null) {
                void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(move.toJamId) });
            }

            if (move.fromJamId !== null) {
                void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(move.fromJamId) });
            }

            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
            void queryClient.invalidateQueries({ queryKey: setsKeys.all() });
        },
    });
}

export type SetPlaying = components['schemas']['SetPlayingResource'];

/** Who's playing in a set, for the page "All N playing ›" opens (agreed 2026-12-28). */
export function setPlayingQueryOptions(setId: number) {
    return queryOptions({
        queryKey: ['set', setId, 'playing'] as const,
        queryFn: async (): Promise<SetPlaying> => unwrap(await api.GET('/sets/{set}/playing', { params: { path: { set: setId } } })).data,
    });
}
